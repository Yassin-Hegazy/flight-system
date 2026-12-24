import type { Page } from '@playwright/test';

/** A few airports as the Catalog knows them, the busiest of each city first. */
const AIRPORTS = [
  { code: 'CAI', name: 'Cairo International Airport', city: 'Cairo', country: 'Egypt' },
  { code: 'LHR', name: 'Heathrow Airport', city: 'London', country: 'United Kingdom' },
  { code: 'LGW', name: 'Gatwick Airport', city: 'London', country: 'United Kingdom' },
  { code: 'ELS', name: 'King Phalo Airport', city: 'East London', country: 'South Africa' },
  { code: 'CDG', name: 'Charles de Gaulle Airport', city: 'Paris', country: 'France' },
  {
    code: 'ORY',
    name: 'Paris-Orly Airport',
    city: 'Paris (Orly, Val-de-Marne)',
    country: 'France',
  },
  {
    code: 'DXB',
    name: 'Dubai International Airport',
    city: 'Dubai',
    country: 'United Arab Emirates',
  },
  {
    code: 'SAN',
    name: 'San Diego International Airport',
    city: 'San Diego',
    country: 'United States',
  },
  {
    code: 'SFO',
    name: 'San Francisco International Airport',
    city: 'San Francisco',
    country: 'United States',
  },
  { code: 'GRU', name: 'Guarulhos International Airport', city: 'São Paulo', country: 'Brazil' },
  { code: 'NBO', name: 'Jomo Kenyatta International Airport', city: 'Nairobi', country: 'Kenya' },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Answers the airport suggestions as the API does: by code, city or airport name. */
export async function stubAirports(page: Page) {
  await page.route('**/api/flights/airports/suggestions?**', (route) => {
    const query = fold(new URL(route.request().url()).searchParams.get('q') ?? '');
    const found = AIRPORTS.filter(
      ({ code, name, city }) =>
        fold(code).startsWith(query) || fold(city).includes(query) || fold(name).includes(query),
    );
    const exact = (code: string) => (fold(code) === query ? 0 : 1);
    return route.fulfill({ json: found.sort((a, b) => exact(a.code) - exact(b.code)) });
  });
}
