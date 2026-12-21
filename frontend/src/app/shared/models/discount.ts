export interface IDiscountValidation {
  valid: boolean;
  code: string;
  message: string;
  discount?: number;
  type?: number;
  amount?: number;
}

export interface IAppliedDiscount {
  code: string;
  amount: number;
}
