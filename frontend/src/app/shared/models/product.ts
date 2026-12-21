export interface IProductCategory {
  id: number;
  title: string;
}

export interface IProduct {
  id: number;
  title: string;
  price: number;
  pictureUrl: string;
  productTypeId: number;
  productBrandId: number;
  productType: string; //title (primary category)
  productBrand: string; //title
  description: string;
  isActive: boolean;
  summary: string;
  productTypeIds?: number[];
  productTypes?: IProductCategory[];
  images?: string[]; // additional gallery image URLs (cover is pictureUrl)
}
