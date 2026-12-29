import api from './client';

export const getAiTools = () =>
  api.get('/ai/tools', { skipCache: true }).then((res) => res.data);

export const chatWithAi = (payload) =>
  api.post('/ai/chat', payload).then((res) => res.data);

export const confirmAiAction = (payload) =>
  api.post('/ai/confirm-action', payload).then((res) => res.data);

export const analyzeAiDocument = (payload) =>
  api.post('/ai/analyze-document', payload).then((res) => res.data);
