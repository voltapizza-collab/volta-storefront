import { renderHook } from "@testing-library/react";
import useCartStudy from "./useCartStudy";

const below = {minimumPaymentAmount:10, met:false, pickupExempt:false};
const met = {...below, met:true};
function fixture(overrides={}) {
  const count=jest.fn(), recordStep=jest.fn();
  const catalog={count,recordStep,aggregateMode:"delivery"};
  const inputs={measuring:true,cartOpen:true,cartBlock:"minimum",minimum:below,hasItems:true,
    suggestionsVisible:false,viewingProduct:false,suggestionOpen:false,validatingCoupon:false,
    scheduleOpen:false,scheduleError:false,scheduleContext:null,...overrides};
  const {result,rerender}=renderHook(data=>useCartStudy(data.catalog,data),{initialProps:{...inputs,catalog}});
  return {count,recordStep,result,update:changes=>rerender({...inputs,catalog,...changes}),
    steps:key=>count.mock.calls.filter(([,step])=>step===key)};
}

test("a menu addition reaches the minimum only once after the discount settles",()=>{
  const {steps,update,result,recordStep}=fixture();
  const complete={cartOpen:false,cartBlock:null,minimum:met};
  update({cartOpen:false});
  result.current.added();
  update({...complete,validatingCoupon:true});
  expect(steps("minimum_met")).toHaveLength(0);
  update({cartOpen:false}); // the discount restored the shortfall
  expect(steps("minimum_met")).toHaveLength(0);
  update(complete);
  update({...complete,cartOpen:true});
  expect(steps("minimum_met")).toEqual([["delivery","minimum_met",null]]);
  expect(steps("added")).toHaveLength(1);
  expect(steps("minimum_offer")).toHaveLength(0);
  expect(recordStep.mock.calls.filter(([step])=>step==="added")).toHaveLength(1);
  expect(JSON.stringify(recordStep.mock.calls)).not.toMatch(/minimum_met|minimum_notice|suggestion/);
});

test.each([{hasItems:false},{minimum:{...met,pickupExempt:true}},{minimum:{...met,minimumPaymentAmount:8}},
  {measuring:false},{catalog:{count:jest.fn(),recordStep:jest.fn(),aggregateMode:"pickup_auto"}}])(
  "reset a previous minimum notice on empty, exempt, different threshold, exit or another store and mode",change=>{
    const {steps,update}=fixture();
    update({cartBlock:null,minimum:met,...change});
    update({cartBlock:null,minimum:met});
    expect(steps("minimum_met")).toHaveLength(0);
  });

test("one suggestion display through refreshes, and a smaller size does not attribute a later resolution to it",()=>{
  const {update,steps,result}=fixture();
  update({suggestionsVisible:true});
  update({suggestionsVisible:false});
  update({suggestionsVisible:true});
  update({viewingProduct:true,suggestionOpen:true});
  result.current.added();
  update({suggestionsVisible:true});
  expect(steps("minimum_met")).toHaveLength(0);
  expect(steps("minimum_offer")).toHaveLength(1);
  update({minimum:met,cartBlock:null});
  expect(steps("minimum_met")).toEqual([["delivery","minimum_met",null]]);
});

test("refreshing an open schedule after an error is not a second opening; menu keeps plain actions",()=>{
  const {update,result,steps,recordStep}=fixture({cartBlock:null,minimum:met,scheduleOpen:true,scheduleContext:"cart_edit"});
  update({scheduleError:true});
  update({scheduleError:false});
  expect(steps("schedule")).toEqual([["delivery","schedule","cart_edit"],["delivery","schedule","technical"]]);
  result.current.scheduleAction("schedule_cancel");
  update({scheduleOpen:false,scheduleContext:null});
  update({cartOpen:false,scheduleContext:null});
  result.current.scheduleAction("schedule_done");
  expect(steps("schedule_done")).toEqual([["delivery","schedule_done",null]]);
  expect(recordStep.mock.calls.filter(([step])=>step==="schedule_done")).toHaveLength(1);
  expect(JSON.stringify(recordStep.mock.calls)).not.toMatch(/cart_edit|schedule_cancel/);
});
