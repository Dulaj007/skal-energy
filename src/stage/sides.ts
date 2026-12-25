/** Flavours stand on the right and on the left in turn, the text takes the other side. */
export const sideOf = (index: number) => (index % 2 === 0 ? 1 : -1);
