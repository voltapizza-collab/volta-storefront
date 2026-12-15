import { pricedMenu, completePrices, availableSizes } from './catalogPrices';

const mixed = {selectSize:['S','M','L'],priceBySize:{S:'',M:'8.25',L:0,XL:14}};
test('a configured price outside selected sizes never supplies the missing price',()=>{
  expect(availableSizes(mixed)).toEqual(['M']);
  expect(completePrices(mixed.selectSize,mixed.priceBySize)).toBe(false);
  expect(completePrices(['M'],mixed.priceBySize)).toBe(true);
  for(const price of [0,null,'',false,true,-1,Infinity,'bad',0.001]){
    expect(pricedMenu([{selectSize:['S'],priceBySize:{S:price,M:10}}])).toEqual([]);
  }
  expect(pricedMenu([{ ...mixed, trendingPricing:{basePriceBySize:mixed.priceBySize}}])[0])
    .toMatchObject({selectSize:['M'],priceBySize:{M:'8.25'},trendingPricing:{basePriceBySize:{M:'8.25'}}});
});

test('a full direct discount requires a real base price and never substitutes another size',()=>{
  const offer = {selectSize:['S','M'],priceBySize:{S:0,M:11},directDiscount:{id:5},originalPriceBySize:{S:8,M:13}};
  expect(availableSizes(offer)).toEqual(['S','M']);
  expect(availableSizes({...offer,originalPriceBySize:{S:'',M:13}})).toEqual(['M']);
  expect(availableSizes({...offer,directDiscount:null})).toEqual(['M']);
});
