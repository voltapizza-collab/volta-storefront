import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../../../setupAxios';
import PromosPanel from './PromosPanel';
import { PromoAvailability } from './PromoAvailability';
import { createBackofficeTranslator } from '../../../constants/i18n';

jest.mock('../../../setupAxios',()=>({get:jest.fn(),post:jest.fn(),put:jest.fn()}));
const issue={choice:true, name:'Complementos',size:'L',count:0,required:1,
  products:[{name:'Ravioli Party Box',reason:'disabled'}]};
const report={id:8,blocked:[{storeId:2,storeName:'Centro',issues:[issue]}]};
const data={storeCount:2,reports:[report]};
const promo={id:8,title:'Combo',totalPrice:29,status:'ACTIVE',items:[
  {type:'PRODUCT',pizzaId:65,name:'BBQ Nuggets',size:'M',quantity:1},
  {type:'CHOICE',categoryName:'Complementos',categoryId:16,size:'L',quantity:1,sizeOptions:['L','M']},
]};
test('the editor lists the affected store, checks the unsaved items and clears the warning on removal',async()=>{
  api.get.mockImplementation(async url=>({data:url.includes('/availability') ? data :
    url.includes('/promos')?{promos:[promo]}:[]}));
  api.post.mockImplementation(async (url,body)=>({data:body.items.length===2 ? data :
    {storeCount:2,reports:[{id:null,blocked:[]}]}}));
  render(<PromosPanel partnerId={1}/>);
  const review=await screen.findByText('Revisar promo');
  expect(screen.getByText('Centro')).toBeInTheDocument();
  expect(screen.getByText(/Ravioli Party Box/)).toBeInTheDocument();
  fireEvent.click(review);
  expect(await screen.findByText('Guardar de todos modos')).toBeEnabled();
  expect(screen.getByText('Opciones disponibles 0/1',{exact:false})).toBeVisible();
  expect(api.post.mock.calls[0][0]).toBe('/api/promos/availability?partnerId=1');
  fireEvent.click(screen.getAllByText('Quitar')[1]);
  expect(screen.getByText('Actualizar promo')).toBeDisabled();
  expect(await screen.findByText(/Todas las tiendas activas/)).toBeVisible();
  expect(screen.queryByText('Centro')).not.toBeInTheDocument();
  expect(api.post.mock.calls[1][1].items).toHaveLength(1);
  expect(api.post.mock.calls[1][1].items[0].name).toBe('BBQ Nuggets');
  expect(api.put).not.toHaveBeenCalled();
});
test.each(['es','it','pt','fr','en'])('availability in %s lists the product, reason and specific location',language=>{
  const t=createBackofficeTranslator(language);
  const {container}=render(<PromoAvailability check={{data}} t={t}/>);
  const area=within(container);
  expect(area.getByText('Centro')).toBeVisible();
  expect(area.getByText(/Ravioli Party Box/)).toHaveTextContent(t('promoCheck.disabled'));
  expect(container.textContent).not.toMatch(/promoCheck|undefined/);
});
test('failed and empty store checks are distinct from successful availability',()=>{
  const retry=jest.fn(),t=createBackofficeTranslator('es');
  const {rerender}=render(<PromoAvailability check={{data:{error:true},retry}} t={t}/>);
  fireEvent.click(screen.getByText('Reintentar'));
  expect(retry).toHaveBeenCalled();
  rerender(<PromoAvailability check={{data:{storeCount:0,reports:[]}}} t={t}/>);
  expect(screen.getByText('No hay tiendas activas.')).toBeVisible();
});
