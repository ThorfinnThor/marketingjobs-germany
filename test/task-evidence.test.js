import test from 'node:test';
import assert from 'node:assert/strict';
import {classify} from '../src/lib/taxonomy.js';

test('named channels take precedence over the generic marketing category',()=>{
 assert.equal(classify('Growth & AI Marketing Manager (m/w/d)').category,'growth-marketing');
 assert.equal(classify('Senior Paid Marketing Strategist').category,'paid-media');
 assert.equal(classify('Praktikum E-Mail & Push Marketing (m/w/d)').category,'email-automation');
 assert.notEqual(classify('Unpaid Marketing Internship').category,'paid-media');
});

test('Growth leadership needs explicit acquisition or lead nurturing responsibilities',()=>{
 for(const [role,duties,expected] of [
  ['VP Growth','Lead performance marketing and affiliate programs, CRM and lifecycle.','growth-marketing'],
  ['Growth Community Lead','Design nurture programs for qualified leads with attribution.','demand-generation'],
  ['E-Commerce Content Expert','A/B-Tests im Amazon Brand Store anhand von KPIs.','cro-experimentation'],
  ['Content Creative/Copywriter','Kampagnen für Social Media auf Instagram.','content-marketing'],
  ['Content Creator & Producer','Ad Creatives in Varianten für Meta Ads testen.','content-marketing']
 ]){
   assert.equal(classify(role,'Your responsibilities: '+duties).category,expected);
   assert.notEqual(classify(role,'Your responsibilities: Office work. Your profile: '+duties).decision,'publish');
 }
});
test('Singular task and German introductory headings stop at the profile',()=>{
 for(const heading of ['Your task','In folgenden Aufgabenbereichen:']){
  assert.equal(classify('Praktikum Social Media',heading+' Social Media Kampagnen').decision,'publish');
  assert.equal(classify('Praktikum Social Media',heading+' Büroarbeit. Das erwarten wir von Dir: Social Media Kampagnen').decision,'review');
 }
});
