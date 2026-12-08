let names: Record<string, string> = {};

export const setCategoryNames = (next: Record<string, string>) => {
  names = next;
};

/** Category name as people should read it in notifications. */
export const categoryName = (category: string): string =>
  names[category] || category.replace(/_/g, ' ').toLowerCase();

export const rupees = (amount: number): string => `Rs. ${amount.toLocaleString('en-US')}`;

export const firstName = (name?: string): string => (name || '').trim().split(/\s+/)[0] || 'Customer';
