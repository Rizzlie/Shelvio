import { markOwnedFormOf, toMarkOwned } from './mark-owned-form';

describe('the "Mam to!" form', () => {
  const today = new Date(2026, 11, 7, 15, 30);

  it('starts empty, dated today at midnight, for an item that kept nothing', () => {
    expect(markOwnedFormOf({ purchase: { price: null, date: null } }, today)).toEqual({
      price: '',
      purchaseDate: new Date(2026, 11, 7),
    });
  });

  it('starts from the price and date a wanted item kept', () => {
    expect(
      markOwnedFormOf(
        { purchase: { price: { amountMinor: 3990, currency: 'PLN' }, date: '2025-03-01' } },
        today,
      ),
    ).toEqual({ price: '39,90', purchaseDate: new Date(2025, 2, 1) });
  });

  it('starts empty for someone who may not see purchase details', () => {
    expect(markOwnedFormOf({}, today)).toEqual({ price: '', purchaseDate: new Date(2026, 11, 7) });
  });

  it('sends the price in grosze and the date as yyyy-MM-dd', () => {
    expect(toMarkOwned({ price: ' 45,9 ', purchaseDate: new Date(2026, 11, 7) })).toEqual({
      purchasePrice: { amountMinor: 4590, currency: 'PLN' },
      purchaseDate: '2026-12-07',
    });
  });

  it('sends null for empty fields', () => {
    expect(toMarkOwned({ price: '', purchaseDate: null })).toEqual({
      purchasePrice: null,
      purchaseDate: null,
    });
  });
});
