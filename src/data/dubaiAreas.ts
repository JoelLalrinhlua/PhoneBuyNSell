/**
 * arsouq currently serves Dubai only.
 * Communities offered for free doorstep pickup.
 */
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

export type DubaiArea = (typeof DUBAI_AREAS)[number];

export const DEFAULT_DUBAI_AREA: DubaiArea = 'Dubai Marina';

export function isDubaiArea(value: unknown): value is DubaiArea {
  return typeof value === 'string' && (DUBAI_AREAS as readonly string[]).includes(value);
}
