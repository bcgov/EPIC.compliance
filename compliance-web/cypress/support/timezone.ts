/// <reference types="cypress" />

const setTimezone = (timezoneId: string) =>
  Cypress.automation("remote:debugger:protocol", {
    command: "Emulation.setTimezoneOverride",
    params: { timezoneId },
  });

/**
 * Pins the browser to Pacific time for the enclosing describe block. In UTC
 * (as on CI) a local date and a UTC date are the same, so a date sent with the
 * wrong offset would go unnoticed.
 */
export const usePacificTime = () => {
  before(() => setTimezone("America/Vancouver"));
  after(() => setTimezone(""));
};

/**
 * Midnight local time on the given YYYY-MM-DD day, as the date picker stores a
 * date. Call it inside a test, once the timezone is pinned, so it holds
 * whatever offset the browser's zone data gives.
 */
export const localMidnight = (date: string) => new Date(`${date}T00:00:00`).toISOString();
