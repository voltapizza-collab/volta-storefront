import { render, fireEvent, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useFunnel, useFunnelStep } from "./FunnelConsent";

const original = global.fetch;
const active = {ok:true, json:async()=>({studyId:11,remainingMs:60000})};
const posts = () => fetch.mock.calls.filter(([,opt]) => opt.method === "POST");
function Page({partner=1, store=2}) {
  const {track, control} = useFunnel(partner,store,"pickup");
  useFunnelStep(track,"menu",true);
  return <>{control}<button onClick={()=>track("added")}>Add</button></>;
}
beforeEach(()=>{
  localStorage.clear(); sessionStorage.clear();
  global.fetch = jest.fn().mockResolvedValue(active);
});
afterEach(()=>{
  global.fetch=original;
  window.history.replaceState({}, "", "/");
  localStorage.clear(); sessionStorage.clear();
});
test("active study without journey consent sends only counters, opt-out persists per business", async()=>{
  const {rerender}=render(<Page/>);
  const stop=await screen.findByRole("button",{name:/Excluir|Exclude/});
  expect(posts()).toHaveLength(1);
  const [url,opt]=posts()[0];
  expect(url).toMatch(/storefront-studies\/count$/);
  expect(opt.credentials).toBe("omit");
  expect(opt.cache).toBe("default");
  expect(fetch.mock.calls[0][1].cache).toBe("no-store");
  expect(opt.referrerPolicy).toBe("no-referrer");
  expect(JSON.parse(opt.body)).toEqual({partnerId:1,storeId:2,studyId:11,mode:"pickup",step:"menu",reason:null});
  expect(sessionStorage.length).toBe(0);
  fireEvent.click(screen.getByText("Add"));
  fireEvent.click(screen.getByText("Add"));
  expect(posts()).toHaveLength(3);
  fireEvent.click(stop);
  fireEvent.click(screen.getByText("Add"));
  expect(posts()).toHaveLength(3);
  rerender(<Page partner={3} store={4}/>);
  await waitFor(()=>expect(posts()).toHaveLength(4));
  expect(JSON.parse(posts()[3][1].body).partnerId).toBe(3);
  rerender(<Page/>);
  fireEvent.click(screen.getByText("Add"));
  expect(posts()).toHaveLength(4);
});
test("inactive studies, failed discovery and test links cannot emit counters",async()=>{
  fetch.mockResolvedValueOnce({ok:true,json:async()=>({})}).mockRejectedValueOnce(new Error("offline"));
  const {rerender}=render(<Page/>);
  await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByText("Add"));
  rerender(<Page partner={2}/>);
  await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));
  window.history.replaceState({}, "", "/?volta_qa=1");
  rerender(<Page partner={3}/>);
  fireEvent.click(screen.getByText("Add"));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(posts()).toHaveLength(0);
});
test("stale tenant response and stop from another tab never count in the next scope",async()=>{
  let done;
  fetch.mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;}));
  const {rerender}=render(<Page/>);
  fetch.mockResolvedValueOnce(active).mockResolvedValueOnce({status:409});
  rerender(<Page partner={7}/>);
  done(active);
  await waitFor(()=>expect(posts()).toHaveLength(1));
  expect(JSON.parse(posts()[0][1].body).partnerId).toBe(7);
  fireEvent.click(screen.getByText("Add"));
  expect(posts()).toHaveLength(1);
});

test("the entrance groups both controls while keeping detailed journeys opt-in",async()=>{
  function Entrance() {
    const {track, control} = useFunnel(1,2,null,{compact:true});
    useFunnelStep(track,"entry",true);
    return control;
  }
  render(<Entrance/>);
  const info=await screen.findByText(/63 d.*as|63 days/, {selector:".sf-studyInfo"});
  expect(info).not.toBeVisible();
  expect(posts()).toHaveLength(1);
  expect(posts()[0][0]).toMatch(/studies\/count$/);
  fireEvent.click(screen.getByText(/Ayudar a mejorar|Help improve/));
  expect(info).toBeVisible();
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  fireEvent.click(screen.getByRole("button",{name:/Excluir|Exclude/}));
  expect(info).not.toBeInTheDocument();
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  expect(posts()).toHaveLength(1);
});
