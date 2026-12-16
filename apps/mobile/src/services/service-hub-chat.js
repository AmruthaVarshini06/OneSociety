import apiClient from '../api/client';
export const getMessages = (requestId) => apiClient.get(`/api/v1/services/chat/${requestId}`);
export const sendMessage = (requestId, text, senderRole = 'USER') => apiClient.post(`/api/v1/services/chat/${requestId}/message`, { text, senderRole });
export const sendPriceOffer = (requestId, offer) => apiClient.post(`/api/v1/services/chat/${requestId}/price-offer`, offer);
export const respondToPriceOffer = (requestId, offerId, action, counterOffer) => apiClient.patch(`/api/v1/services/chat/${requestId}/price-offer/${offerId}`, {
    action,
    counterOffer,
});
