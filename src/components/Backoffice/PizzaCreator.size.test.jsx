import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import PizzaCreator from './PizzaCreator';
import api from '../../setupAxios';
jest.mock('../../setupAxios',()=>({__esModule:true,default:{get:jest.fn(),put:jest.fn()}}));

test('edit only the enabled variant, submit descriptions separately from prices', async () => {
  const product = {id:63,name:'Donus Mix',categoryId:2,category:'Postres',status:'ACTIVE',
    ingredients:[],selectSize:['S','M'],priceBySize:{S:3.5,M:7.5},descriptionBySize:{S:'4 unidades'}};
  api.get.mockImplementation(async url=>({data:url.startsWith('/api/pizzas?')?[product]:url.includes('categories')?[{id:2,name:'Postres'}]:[]}));
  api.put.mockResolvedValue({data:{ok:true}});
  window.alert = jest.fn();
  window.scrollTo = jest.fn();
  render(<PizzaCreator partner={{partnerId:1,storeId:1}}/>);
  fireEvent.click((await screen.findAllByRole('button',{name:/Postres.*1 producto/})).find(el=>el.tagName==='BUTTON'));
  fireEvent.click(await screen.findByRole('button',{name:'Editar'}));
  expect(screen.getByLabelText('S · Detalle opcional')).toHaveValue('4 unidades');
  expect(screen.queryByLabelText('L · Detalle opcional')).toBeNull();
  const field = screen.getByLabelText('M · Detalle opcional');
  expect(field).toHaveAttribute('maxlength','40');
  fireEvent.change(field,{target:{value:'9 unidades'}});
  fireEvent.click(screen.getByRole('button',{name:'Guardar producto'}));
  await waitFor(()=>expect(api.put).toHaveBeenCalled());
  const [url,data] = api.put.mock.calls[0];
  expect(url).toBe('/api/pizzas/63');
  expect(JSON.parse(data.get('descriptionBySize'))).toEqual({S:'4 unidades',M:'9 unidades'});
  expect(JSON.parse(data.get('priceBySize'))).toEqual({S:3.5,M:7.5});
});

test('one help line switches between detail guidance and missing prices', async () => {
  api.get.mockResolvedValue({data:[]});
  render(<PizzaCreator partner={{partnerId:1,storeId:1}}/>);
  await screen.findByText(/El detalle se muestra en la carta/);
  const help = screen.getByText(/El detalle se muestra en la carta/);
  const extraSize = screen.getByRole('checkbox', {name:'L'});
  fireEvent.click(extraSize);
  const price = screen.getByLabelText('L · EUR');
  expect(help).toHaveTextContent('Introduce un precio mayor que cero para L.');
  expect(price).toHaveAccessibleDescription(help.textContent);
  fireEvent.change(price,{target:{value:'12'}});
  expect(help).toHaveTextContent(/El detalle se muestra en la carta/);
  fireEvent.change(price,{target:{value:''}});
  expect(help).toHaveTextContent(/para L\./);
  fireEvent.click(extraSize);
  expect(help).toHaveTextContent(/El detalle se muestra en la carta/);
});
