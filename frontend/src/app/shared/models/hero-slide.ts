export interface IHeroSlide {
  id?: number;
  image: string;
  imageUrl?: string;
  alt: string;
  position: string;
  titleLight: string;
  titleAccent: string;
  tagline: string;
  subtitle: string;
  sortOrder?: number;
}

export const DEFAULT_HERO_SUBTITLE =
  'فریم‌های اورجینال برندهای لوکس؛ انتخاب دقیق، ضمانت اصالت و تست مجازی روی چهرهٔ تو.';

export const DEFAULT_HERO_SLIDES: IHeroSlide[] = [
  { image: 'cat-special.png', tagline: 'The Statement Edit', alt: 'مدل با عینک آفتابی بزرگ از کالکشن عینک مهندس', position: '60% 32%', titleLight: 'نگاهت را', titleAccent: 'قاب بگیر', subtitle: DEFAULT_HERO_SUBTITLE },
  { image: 'hero-amber.jpg', tagline: 'Golden Hour', alt: 'مدل با عینک آفتابی کهربایی در نور طلایی غروب', position: '57% 30%', titleLight: 'نگاهت را', titleAccent: 'قاب بگیر', subtitle: DEFAULT_HERO_SUBTITLE },
  { image: 'cat-nature.png', tagline: 'The Aviator Edit', alt: 'مدل با فریم خلبانی از کالکشن عینک مهندس', position: '60% 22%', titleLight: 'نگاهت را', titleAccent: 'قاب بگیر', subtitle: DEFAULT_HERO_SUBTITLE },
  { image: 'hero-man.jpg', tagline: 'The Tailor Edit', alt: 'آقای با عینک طبی طلایی از کالکشن عینک مهندس', position: '56% 20%', titleLight: 'نگاهت را', titleAccent: 'قاب بگیر', subtitle: DEFAULT_HERO_SUBTITLE }
];
