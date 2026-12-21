//! Zero-dependency deterministic fixed-point cycle scheduler for simulation & MCU timers.

use std::cmp::Ordering;
use std::collections::BinaryHeap;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ScheduledEvent {
    pub tick_us: u64,
    pub task_id: u32,
}

impl Ord for ScheduledEvent {
    fn cmp(&self, other: &Self) -> Ordering {
        other.tick_us.cmp(&self.tick_us).then_with(|| other.task_id.cmp(&self.task_id))
    }
}

impl PartialOrd for ScheduledEvent {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// Min-heap event scheduler with monotonic microsecond clock.
#[derive(Default)]
pub struct CycleScheduler {
    now_us: u64,
    queue: BinaryHeap<ScheduledEvent>,
}

impl CycleScheduler {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn now_us(&self) -> u64 {
        self.now_us
    }

    pub fn schedule_after(&mut self, delay_us: u64, task_id: u32) {
        self.queue.push(ScheduledEvent {
            tick_us: self.now_us.saturating_add(delay_us),
            task_id,
        });
    }

    /// Pop all due events up to `target_us` in deterministic `(tick_us, task_id)` order.
    pub fn advance_to(&mut self, target_us: u64) -> Vec<ScheduledEvent> {
        self.advance_to_bounded(target_us, usize::MAX)
    }

    /// [`advance_to`](Self::advance_to) with a hard cap on popped events.
    ///
    /// Events beyond the cap stay queued (nothing is lost) and the clock only
    /// advances to the last popped tick, so WASM can never hang on a huge queue.
    pub fn advance_to_bounded(&mut self, target_us: u64, max_events: usize) -> Vec<ScheduledEvent> {
        let mut due = Vec::new();
        while due.len() < max_events {
            let Some(&ev) = self.queue.peek() else { break };
            if ev.tick_us > target_us {
                break;
            }
            if let Some(popped) = self.queue.pop() {
                self.now_us = popped.tick_us;
                due.push(popped);
            }
        }
        if due.len() < max_events && target_us > self.now_us {
            self.now_us = target_us;
        }
        due
    }

    /// Number of events still waiting in the queue.
    pub fn pending(&self) -> usize {
        self.queue.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fires_events_in_deterministic_order() {
        let mut s = CycleScheduler::new();
        s.schedule_after(500, 2);
        s.schedule_after(100, 1);
        s.schedule_after(100, 0);
        let due = s.advance_to(1000);
        assert_eq!(due.len(), 3);
        assert_eq!((due[0].tick_us, due[0].task_id), (100, 0));
        assert_eq!((due[1].tick_us, due[1].task_id), (100, 1));
        assert_eq!((due[2].tick_us, due[2].task_id), (500, 2));
        assert_eq!(s.now_us(), 1000);
    }

    #[test]
    fn bounded_advance_keeps_unprocessed_events_queued() {
        let mut s = CycleScheduler::new();
        for i in 0..10 {
            s.schedule_after(10, i);
        }
        let due = s.advance_to_bounded(1000, 4);
        assert_eq!(due.len(), 4);
        assert_eq!(s.pending(), 6, "the cap must not drop events");
        assert_eq!(s.now_us(), 10, "clock stops at the last popped tick when capped");
        let rest = s.advance_to(1000);
        assert_eq!(rest.len(), 6);
        assert_eq!(s.now_us(), 1000);
        assert_eq!(s.pending(), 0);
    }
}
