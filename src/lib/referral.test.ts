import { describe, expect, it } from 'vitest';
import { referralChannel, initReferralSession, readReferralSession, clearReferralSession, REFERRAL_CHANNELS } from './referral';
import { eventPath, setCohort } from './track';

describe('referral attribution', () => {
  it('reads every channel back from its own name as a tag (the /q hop writes channel names)', () => {
    for (const channel of REFERRAL_CHANNELS) expect(referralChannel(`?utm_source=${channel}`, '')).toBe(channel);
    expect(referralChannel('?utm_source=video', '')).toBe('video');
  });

  it('recognizes only allowlisted tags and hostnames, with tags taking precedence', () => {
    expect(referralChannel('?utm_source=Twitter&utm_campaign=secret', 'https://reddit.com/r/nba/')).toBe('x');
    expect(referralChannel('', 'https://www.reddit.com/r/nba/?private=value')).toBe('reddit');
    expect(referralChannel('?utm_source=embed', '')).toBe('embed');
    expect(referralChannel('?utm_source=how-to-play', '')).toBe('guide');
    expect(referralChannel('?utm_source=playlin', '')).toBe('playlin');
  });
  it.each([
    ['x', 'x'], ['threads', 'threads'], ['reddit', 'reddit'], ['email', 'email'],
    ['newsletter', 'email'], ['listdle', 'directory'], ['alldle', 'alldle'],
    ['creator', 'creator'], ['embed', 'embed'], ['google', 'search'], ['bing', 'search'],
    ['whatsapp', 'groupchat'], ['tiktok', 'video'], ['producthunt', 'launch'],
  ])('maps %s to the fixed channel %s', (tag, channel) => {
    expect(referralChannel('?utm_source=' + tag, '')).toBe(channel);
  });
  it('does not use arbitrary values, object prototype names, internal or spoofed hosts', () => {
    for (const x of ['user@example.com','__proto__','constructor','toString','%3Cscript%3E']) expect(referralChannel('?utm_source='+x, '')).toBeNull();
    expect(referralChannel('', 'https://reddit.com.evil.test/')).toBeNull();
    expect(referralChannel('', 'https://www.statwindow.app/how-to-play.html')).toBeNull();
    expect(referralChannel('', 'javascript:alert(1)')).toBeNull();
    expect(referralChannel('?utm_source=unknown', 'https://www.reddit.com/r/nba/')).toBeNull();
  });
  it('retains QA and season isolation for fixed event paths', () => {
    try {
      setCohort('qa');
      expect(eventPath({name:'referral',channel:'x',step:'landing',cohort:'s1'})).toBe('/e/qa/referral/x/landing');
      setCohort('s1');
      expect(eventPath({name:'referral',channel:'playlin',step:'complete'})).toBe('/e/s1/referral/playlin/complete');
    } finally { setCohort('beta'); }
  });
});

describe('tab-scoped referral continuity', () => {
  const origin='https://www.statwindow.app';
  const day = '2026-11-28';
  const tomorrow = '2026-11-29';
  const makeStore=()=>{
    const data=new Map<string,string>();
    return { data, getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);} };
  };
  it('restores only a fixed channel on reload without another landing event',()=>{
    const store=makeStore();
    expect(initReferralSession('s1','?utm_source=reddit&utm_campaign=private','',origin,store,day)).toEqual({channel:'reddit',landing:true});
    expect([...store.data.values()]).toEqual([day + ':reddit']);
    expect(initReferralSession('s1','',origin+'/how-to-play.html',origin,store,day)).toEqual({channel:'reddit',landing:false});
    expect(readReferralSession('s1', day, store)).toBe('reddit');
    expect(readReferralSession('qa', day, store)).toBeNull();
    clearReferralSession(store);
    expect(store.data.size).toBe(0);
    expect(readReferralSession('s1', day, store)).toBeNull();
  });
  it('clears stale attribution for an unknown external arrival, unknown explicit tag or new cohort',()=>{
    const store=makeStore();
    const seed=()=>initReferralSession('s1','?utm_source=reddit','',origin,store,day);
    seed();expect(initReferralSession('s1','','https://unknown.example',origin,store,day).channel).toBeNull();
    seed();expect(initReferralSession('s1','?utm_source=private','',origin,store,day).channel).toBeNull();
    seed();expect(initReferralSession('qa','','',origin,store,day).channel).toBeNull();
    expect(store.data.size).toBe(0);
    clearReferralSession(store);
  });
  it('does not count a tagged reload or history restore as a new landing', () => {
    const store = makeStore();
    const tag = '?utm_source=reddit';
    expect(initReferralSession('s1', tag, '', origin, store, day)).toEqual({ channel: 'reddit', landing: true });
    expect(initReferralSession('s1', tag, '', origin, store, day, true)).toEqual({ channel: 'reddit', landing: false });
    expect(initReferralSession('s1', tag, '', origin, store, tomorrow, true)).toEqual({ channel: null, landing: false });
    expect(store.data.size).toBe(0);
    expect(initReferralSession('s1', tag, '', origin, store, tomorrow)).toEqual({ channel: 'reddit', landing: true });
  });

  it('clears an open tab at the next Eastern day and rejects old or undated stored values', () => {
    const store = makeStore();
    const tag = '?utm_source=x';
    initReferralSession('s1', tag, '', origin, store, day);
    expect(readReferralSession('s1', tomorrow, store)).toBeNull();
    expect(store.data.size).toBe(0);

    for (const expired of ['x', day + ':x']) {
      store.setItem('stat-window:referral:s1', expired);
      expect(initReferralSession('s1', '', '', origin, store, tomorrow)).toEqual({ channel: null, landing: false });
      expect(store.data.size).toBe(0);
    }
  });
  it('rejects tampered storage and works without writable storage',()=>{
    const store=makeStore();
    store.setItem('stat-window:referral:s1', day + ':private-user-id');
    expect(initReferralSession('s1','','',origin,store,day).channel).toBeNull();
    expect(initReferralSession('s1','?utm_source=x','',origin,null,day)).toEqual({channel:'x',landing:true});
    expect(initReferralSession('s1','','',origin,null,day).channel).toBeNull();
    clearReferralSession(store);
  });
});

describe('mobile, in-app and directory arrivals', () => {
  const IG = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109 (iPhone15,2; iOS 18_1; en_US; en; scale=3.00; 1179x2556; 670950046) Safari/604.1';
  const TT = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 musical_ly_2023709030 BytedanceWebview/d8a21c6';
  const FB = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0.0.40.108;FBBV/0;FBDV/iPhone15,2]';
  const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  it('recognizes link shims and Foundplay by exact host', () => {
    expect(referralChannel('', 'https://l.instagram.com/')).toBe('video');
    expect(referralChannel('', 'https://lm.facebook.com/')).toBe('facebook');
    expect(referralChannel('', 'https://foundplay.io/daily')).toBe('foundplay');
    expect(referralChannel('', 'https://bsky.app/profile/x')).toBe('bluesky');
    expect(referralChannel('?utm_source=foundplay', '')).toBe('foundplay');
    expect(referralChannel('?utm_source=question', '')).toBe('question');
    expect(referralChannel('', 'https://evil.foundplay.io.example/')).toBeNull();
  });
  it('names the app from its in-app user agent only when there is no tag and no referrer', () => {
    expect(referralChannel('', '', IG)).toBe('video');
    expect(referralChannel('', '', TT)).toBe('video');
    expect(referralChannel('', '', FB)).toBe('facebook');
    expect(referralChannel('', '', SAFARI)).toBeNull();
    expect(referralChannel('', 'https://reddit.com/', IG)).toBe('reddit');
    expect(referralChannel('?utm_source=creator', '', IG)).toBe('creator');
  });
  it('credits the calendar reminder link as its own channel', () => {
    expect(referralChannel('?from=calendar', '')).toBe('reminder');
    expect(referralChannel('?utm_source=calendar', '')).toBe('reminder');
  });
});
