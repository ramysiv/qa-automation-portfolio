export const SAUCE_PASSWORD = process.env.SAUCE_PASSWORD ?? 'secret_sauce';

export const users = {
  standard: { username: process.env.SAUCE_USER ?? 'standard_user', password: SAUCE_PASSWORD },
  lockedOut: { username: 'locked_out_user', password: SAUCE_PASSWORD },
} as const;

export const checkoutInfo = {
  firstName: 'Ramy',
  lastName: 'Bezerra',
  postalCode: '60000-000',
} as const;

export const products = {
  backpack: { slug: 'sauce-labs-backpack', name: 'Sauce Labs Backpack', price: 29.99 },
  bikeLight: { slug: 'sauce-labs-bike-light', name: 'Sauce Labs Bike Light', price: 9.99 },
  onesie: { slug: 'sauce-labs-onesie', name: 'Sauce Labs Onesie', price: 7.99 },
} as const;

export type Product = (typeof products)[keyof typeof products];
