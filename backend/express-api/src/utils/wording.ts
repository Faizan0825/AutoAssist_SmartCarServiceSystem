const CATEGORY_NAMES: Record<string, string> = {
  ENGINE_DIAGNOSTIC: 'Engine',
  BRAKE_SERVICE: 'Brakes',
  BATTERY_REPLACEMENT: 'Battery',
  AC_SERVICE: 'AC and cooling',
  ROUTINE_MAINTENANCE: 'Oil and service',
  WHEEL_ALIGNMENT: 'Tyres and wheels',
  EMERGENCY_ROADSIDE_ASSISTANCE: 'Roadside help',
  OTHER: 'Other problem',
};

/** Category name as people should read it in notifications. */
export const categoryName = (category: string): string =>
  CATEGORY_NAMES[category] || category.replace(/_/g, ' ').toLowerCase();

export const rupees = (amount: number): string => `Rs. ${amount.toLocaleString('en-US')}`;