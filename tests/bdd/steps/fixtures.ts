import { test as base, createBdd } from 'playwright-bdd';
import { test as uiTest } from '@fixtures';
import { mergeTests } from '@playwright/test';
import type { Product } from '@data/testData';

/** Scenario-scoped state shared between steps (a fresh object per scenario). */
export interface World {
  cart: Product[];
}

export const test = mergeTests(base, uiTest).extend<{ world: World }>({
  world: async ({}, use) => {
    await use({ cart: [] });
  },
});

export const { Given, When, Then } = createBdd(test);
