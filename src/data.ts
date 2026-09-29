import type { Category } from './engine';

// Adding a category means adding a JSON file to data/categories/. No code changes.
const modules = import.meta.glob<Category>('../data/categories/*.json', {
  eager: true,
  import: 'default',
});

export const allCategories: Category[] = Object.values(modules);
