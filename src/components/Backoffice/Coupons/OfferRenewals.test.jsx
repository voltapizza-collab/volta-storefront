import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import api from '../../../setupAxios';
import OfferRenewals, { OfferStatus, RenewButton } from './OfferRenewals';

jest.mock('../../../setupAxios',()=>({get:jest.fn(),patch:jest.fn()}));
const row={id:9,status:'ACTIVE',name:'Otoño',expiresAt:'2020-12-01T22:00:00.000Z',updatedAt:'2020-11-30T12:00:00.000Z',
  usageUnlimited:true,editable:true,renewable:true};
beforeEach(()=>{
  HTMLDialogElement.prototype.showModal=function(){ this.setAttribute('open',''); };
  HTMLDialogElement.prototype.close=function(){ this.removeAttribute('open'); };
  api.get.mockReset().mockResolvedValue({data:{ok:true,items:[row]}});
  api.patch.mockReset().mockResolvedValue({data:{ok:true}});
});

test.each([['coupons','cupón'],['qr','token QR'],['promos','promo'],['deals','Top Deal']])(
  '%s renew button opens its dates and only submits the chosen offer',async(section,label)=>{
    render(<OfferRenewals partnerId={7} section={section}>
      <OfferStatus row={row} dates/><RenewButton row={row}/>
    </OfferRenewals>);
    expect(screen.getByText(/^Caducad/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Renovar'}));
    const dialog=await screen.findByRole('dialog',{name:'Renovar '+label});
    expect(api.get.mock.calls[0][0]).toContain('section='+section+'&page=1&id=9');
    expect(api.patch).not.toHaveBeenCalled();
    const activeFrom='2099-04-04T11:00',expiresAt='2099-05-01T22:00';
    fireEvent.change(within(dialog).getByLabelText('Nuevo inicio'),{target:{value:activeFrom}});
    fireEvent.change(within(dialog).getByLabelText('Nuevo vencimiento'),{target:{value:expiresAt}});
    fireEvent.click(within(dialog).getByText('Confirmar renovación'));
    expect(await screen.findByText('Oferta renovada.')).toBeInTheDocument();
    expect(api.patch).toHaveBeenCalledWith('/api/coupons/renewals',{partnerId:7,id:9,section,updatedAt:row.updatedAt,
      previousExpiry:row.expiresAt,activeFrom:new Date(activeFrom).toISOString(),expiresAt:new Date(expiresAt).toISOString()});
  });

test('multiple expired codes require an explicit choice and cancellation does not write',async()=>{
  api.get.mockResolvedValueOnce({data:{ok:true,items:[row,{...row,id:10,name:'Invierno'}]}});
  render(<OfferRenewals partnerId={7} section="coupons" request={{target:'renew-coupons'}}/>);
  const dialog=await screen.findByRole('dialog',{name:/Elige la oferta/});
  fireEvent.click(within(dialog).getByText(/Invierno/));
  expect(await screen.findByRole('dialog',{name:'Renovar cupón'})).toHaveTextContent('Invierno');
  fireEvent.click(screen.getByText('Cancelar'));
  await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.patch).not.toHaveBeenCalled();
});

test.each([{editable:false},{renewable:false},{status:'DISABLED'},{expiresAt:null},{expiresAt:'2099-01-01'}])(
  'no renewal button if unavailable %j', props => {
    render(<OfferRenewals section="coupons"><RenewButton row={{...row,...props}}/></OfferRenewals>);
    expect(screen.queryByText('Renovar')).toBeNull();
  });
