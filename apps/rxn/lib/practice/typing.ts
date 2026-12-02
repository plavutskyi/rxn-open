/** What the person types in Demo's ticket: digits and one point — a comma read as the point. */
export const typing = (value: string): string => {
  const cleaned = value.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  return rest.length ? `${whole}.${rest.join('')}` : whole!;
};
