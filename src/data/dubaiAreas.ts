/**
 * arsouq serves customers across the UAE, Oman, Qatar, wider GCC, and beyond.
 * Existing Dubai exports are preserved for backwards compatibility.
 */

export const SHIPPING_COUNTRIES = [
  'United Arab Emirates',
  'Oman',
  'Qatar',
  'Saudi Arabia',
  'Kuwait',
  'Bahrain',
  'Other Country',
] as const;

export type ShippingCountry = (typeof SHIPPING_COUNTRIES)[number];

export const DEFAULT_COUNTRY: ShippingCountry = 'United Arab Emirates';

export const DUBAI_AREAS = [
  'Al Barsha',
  'Al Furjan',
  'Al Garhoud',
  'Al Jaddaf',
  'Al Karama',
  'Al Mankhool',
  'Al Mizhar',
  'Al Nahda',
  'Al Quoz',
  'Al Qusais',
  'Al Rashidiya',
  'Al Satwa',
  'Al Sufouh',
  'Al Warqa',
  'Arabian Ranches',
  'Bur Dubai',
  'Business Bay',
  'City Walk',
  'DAMAC Hills',
  'Deira',
  'DIFC',
  'Discovery Gardens',
  'Downtown Dubai',
  'Dubai Creek Harbour',
  'Dubai Hills Estate',
  'Dubai Investments Park',
  'Dubai Marina',
  'Dubai Silicon Oasis',
  'Dubai South',
  'Dubai Sports City',
  'Emirates Hills',
  'International City',
  'Jebel Ali',
  'Jumeirah',
  'Jumeirah Beach Residence (JBR)',
  'Jumeirah Lake Towers (JLT)',
  'Jumeirah Village Circle (JVC)',
  'Jumeirah Village Triangle (JVT)',
  'Meydan',
  'Mirdif',
  'Motor City',
  'Muhaisnah',
  'Oud Metha',
  'Palm Jumeirah',
  'The Greens',
  'The Springs',
  'Umm Suqeim',
  'Other area in Dubai',
] as const;

export const SERVICE_LOCATIONS: readonly string[] = [
  // UAE — Major Cities & Emirates
  'Abu Dhabi',
  'Sharjah',
  'Ajman',
  'Ras Al Khaimah',
  'Fujairah',
  'Umm Al Quwain',
  'Al Ain',
  // Oman
  'Muscat',
  'Seeb',
  'Salalah',
  'Sohar',
  'Nizwa',
  'Sur',
  'Barka',
  // Qatar
  'Doha',
  'Lusail',
  'Al Wakrah',
  'Al Rayyan',
  'Al Khor',
  // Wider GCC
  'Riyadh',
  'Jeddah',
  'Dammam',
  'Kuwait City',
  'Manama',
  // Dubai Communities
  ...DUBAI_AREAS,
];

export type ServiceLocation = string;
export type DubaiArea = string;

export const DEFAULT_DUBAI_AREA: DubaiArea = 'Dubai Marina';

export function isDubaiArea(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 2;
}
