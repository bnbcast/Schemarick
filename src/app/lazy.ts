/* Shared lazy route chunk loaders (keeps preloading consistent across views). */
export const loadStudio = () => import('../Studio.tsx');
export const loadLearn = () => import('../Learn.tsx');
export const loadTools = () => import('../Tools.tsx');
