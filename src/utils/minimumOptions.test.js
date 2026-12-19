import { minimumOptions } from './minimumOptions';

const product = (pizzaId, price, attrs = {}) => ({
  pizzaId, name:'Item '+pizzaId, selectSize:['M'], priceBySize:{M:price}, ...attrs
});
const now = Date.parse('2026-12-19T10:00:00Z');
const select = (items, lines=[], delivery=false, partner={}) =>
  minimumOptions(items, 2.5, lines, delivery, partner, 5, now);

test('two least expensive distinct products, one eligible configured size each', () => {
  const sized = product(2, 1, { selectSize:['S','M','L'], priceBySize:{S:2.49,M:'2.50',L:3,X:0} });
  expect(select([product(1,4),sized,product(3,3),product(4,2.49)]).map(o=>[o.item.pizzaId,o.size,o.price]))
    .toEqual([[2,'M',2.5],[3,'M',3]]);
});
test('filters unavailable, dated, promotional, invalid and already reserved items', () => {
  expect(select([product(1,0),product(2,5,{available:false}),product(3,6,{directDiscount:{id:5}}),
    product(4,7,{trendingPricing:{}}),product(5,9,{availableUntil:'2026-12-19T10:00:00Z'}),
    product(6,5,{launchAt:'2026-12-20'}),product(7,3,{stock:1}),product(8,3),product(9,'abc')],
    [{pizzaId:7,qty:1},{pizzaId:8,availabilityRejected:true}])).toEqual([]);
});
test('delivery respects configured pizza limit and does not suggest opening a new delivery block', () => {
  const items = [product(1,3,{category:'Pizzas'}),product(2,4,{category:'Postres'})];
  const cart = qty => [{qty,deliveryUnits:1}];
  expect(select(items,cart(5),true).map(o=>o.item.pizzaId)).toEqual([2]);
  expect(select(items,cart(2),true,{deliveryMaxPizzasPerOrder:2})).toHaveLength(1);
  expect(select(items,cart(5),true,{deliveryPricingMode:'VARIABLE'})).toHaveLength(2);
  expect(select(items,cart(5),false,{deliveryMaxPizzasPerOrder:1})).toHaveLength(2);
});
