import { expect, it } from 'vitest';
import { boundaryPoints, pointsToBoundary } from './zones';

const square = [[29.97, 31.08], [29.97, 31.09], [29.99, 31.09]] as [number, number][];

it('turns the corners into a closed GeoJSON polygon, longitude first', () => {
  expect(pointsToBoundary(square)).toEqual({ type: 'Polygon', coordinates: [[[31.08, 29.97], [31.09, 29.97], [31.09, 29.99], [31.08, 29.97]]] });
});

it('has no border under three corners', () => {
  expect(pointsToBoundary(square.slice(0, 2))).toBeNull();
});

it('reads back what the database returns', () => {
  const saved = { type: 'MultiPolygon', coordinates: [pointsToBoundary(square)!.coordinates] };
  expect(boundaryPoints(saved)).toEqual(square);
  expect(boundaryPoints(null)).toEqual([]);
});
