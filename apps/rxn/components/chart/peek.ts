import { gridPictureFrom, typedNumber, type GridFields } from '../grid/picture.ts';
import { ladderPicture, type DraftPicture } from './draft-lines.ts';

/**
 * The phone's ticket laid aside (`draft.ts` `peek`): its panels are gone, its pictures stay — and a drag
 * of an end on the chart changes the form, so the picture is laid out again from the form, as the panel would: a grid
 * from its fields and its recipe (`../grid/picture.ts`), a scale's ladder from its prices. A picture with no recipe stands
 * as it was put; one whose form no longer makes it goes.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

export type DraftForms = Readonly<{ grid: GridFields; scale: Readonly<{ scaleFrom: string; scaleTo: string; scaleCount: number }> }>;

/**
 * `price` — the price now: a grid's lines take their side from it (a buy under it, a sell over it), never from the price
 * its picture was put at; without one, that price.
 */
export function pictureFromForms(picture: DraftPicture, forms: DraftForms, price: number | null = null): DraftPicture | null {
  const recipe = picture.recipe;
  if (!recipe) return picture;
  if (recipe.kind === 'grid') return gridPictureFrom(forms.grid, { coin: picture.coin, practice: picture.practice, recipe: price !== null && Number.isFinite(price) && price > 0 ? { ...recipe, price } : recipe });
  return ladderPicture({ coin: picture.coin, from: typedNumber(forms.scale.scaleFrom), to: typedNumber(forms.scale.scaleTo), count: forms.scale.scaleCount, recipe });
}
