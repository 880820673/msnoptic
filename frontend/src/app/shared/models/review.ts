export interface IProductReview {
  id: number;
  authorName: string;
  rating: number;
  title?: string | null;
  comment: string;
  adminReply?: string | null;
  created: string;
}

export interface IProductReviewsResponse {
  average: number;
  count: number;
  items: IProductReview[];
}

export interface IProductReviewRequest {
  authorName: string;
  phoneNumber: string;
  rating: number;
  title?: string;
  comment: string;
}
