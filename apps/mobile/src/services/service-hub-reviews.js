import apiClient from '../api/client';
export const submitReview = (data) => apiClient.post('/api/v1/services/reviews', data);
export const getProviderReviews = (profileId) => apiClient.get(`/api/v1/services/reviews/provider/${profileId}`);
export const reportReviewAbuse = (reviewId, reason) => apiClient.patch(`/api/v1/services/reviews/${reviewId}/report-abuse`, { reason });
export const removeReview = (reviewId) => apiClient.delete(`/api/v1/services/reviews/${reviewId}`);
