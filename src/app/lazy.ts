/* Shared lazy route chunk loaders (keeps preloading consistent across views). */
export const loadStudio = () => import('../Studio.jsx');
export const loadLearn = () => import('../Learn.jsx');
export const loadTools = () => import('../Tools.jsx');
