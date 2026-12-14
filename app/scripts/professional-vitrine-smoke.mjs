import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const base = process.env.VITRINE_TEST_URL || "http://127.0.0.1:3100";
assert(/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(base), "Teste apenas em servidor descartável local.");
const dir = process.env.FISIOAPP_DATA_DIR;
assert(dir?.startsWith("/tmp/fisioapp-vitrine-qa-"), "Diretório de teste local obrigatório.");
const { demos, tokens, tomorrow } = JSON.parse(await readFile(join(dir, "fixture.json"), "utf8"));
async function response(path, expect, init) {
  const r = await fetch(base + path, init);
  if (r.status !== expect) assert.fail(`${path}: esperado ${expect}, recebido ${r.status} ${(await r.text()).slice(0,180)}`);
  return r;
}
const fixture = (i, body, method="PATCH") => ({method,headers:{"content-type":"application/json",cookie:`fisioapp_session=${tokens[i]}`},body:JSON.stringify(body)});
const img = async (idx) => {
  const file = await sharp({create:{width:900,height:760,channels:3,background:["#d5a18d","#b9d8c9","#e9d0ae","#9dc4c4","#f2c6cc"][idx]}}).webp().toBuffer();
  const out = {id:`fixture-${idx}`,src:"data:image/webp;base64,"+file.toString("base64"),alt:`Imagem fictícia ${idx}`,x:21,y:38,zoom:1.2};
  await writeFile(join(dir,`image-${idx}.webp`), file);
  return out;
};
const made = await Promise.all([0,1,2,3,4].map(img));
const jsonHeaders={"content-type":"application/json"};
const secrets=/PACIENTE-NAO-EXIBIR|SERVICO-NAO-EXIBIR|LOCAL-NAO-EXIBIR|ENDERECO-NAO-EXIBIR|DOMICILIO-NAO-EXIBIR|PIX-NAO-EXIBIR|PRIVADO-NAO-EXIBIR|ASSINATURA-NAO-EXIBIR|MOTIVO-NAO-EXIBIR|privado@example\.test/i;
const pub = d => "/api/public-professional/" + d.slug;
const settings = "/api/public-profile";
await response(settings,401);
for (let i=0;i<demos.length;i++) {
  const d=demos[i], page="/profissional/"+d.slug;
  const blank=await response(page,200);const before=await blank.text();
  assert.match(before,/pv-arch/);assert.doesNotMatch(before,/class="pv-section pv-gallery"/);
  assert.doesNotMatch(before,secrets);
  const claim = await response(pub(d),200);assert.doesNotMatch(await claim.text(),secrets);
  const liveSlots = await (await response(pub(d)+"?slots=1&serviceId=active",200)).json();
  assert.deepEqual(liveSlots.slots.filter(t=>t.date===tomorrow).map(t=>t.time),["11:00","12:00"]);
  await response(pub(d),400,{method:"POST",headers:jsonHeaders,body:JSON.stringify({name:"Paciente Exemplo",phone:"81999900000",serviceId:"active",consent:true,requestedSlot:{date:tomorrow,time:"10:00"}})});
  await response(settings,400,fixture(i,{action:"publish_media",revision:0,confirmed:false,cover:made[i],logo:null,gallery:[]}));
  const got=await (await response(settings,200,fixture(i,{action:"publish_media",revision:0,confirmed:true,cover:made[i],logo:i?made[0]:null,gallery:[made[2],made[3],made[4]]}))).json();
  assert.equal(got.media.gallery.length,3);
  const initialCover=got.media.cover.id;
  const photo=await response(pub(d)+"/media/"+initialCover+"?size=mobile",200);
  assert.equal(photo.headers.get("content-type"),"image/webp");
  const mobile=await sharp(Buffer.from(await photo.arrayBuffer())).metadata();assert.ok(mobile.width<=640);
  const share=await response(pub(d)+"/share",200);
  const og=await sharp(Buffer.from(await share.arrayBuffer())).metadata();assert.equal(og.width,1200);
  await response(pub(demos[1-i])+"/media/"+initialCover,404);
  await response(settings,409,fixture(i,{action:"remove_media",revision:0,id:initialCover}));
  const html = await (await response(page,200)).text();
  assert.match(html,/class="pv-section pv-gallery"/);assert.ok(html.includes("/share"));assert.match(html,/Imagem fictícia/);assert.doesNotMatch(html,secrets);
  await response(settings,200,fixture(i,{action:"publish_media",revision:1,confirmed:true,cover:made[4-i],logo:got.media.logo&&{id:got.media.logo.id,alt:got.media.logo.alt},gallery:[...got.media.gallery].reverse().map(im=>({id:im.id,alt:im.alt}))}));
  await response(pub(d)+"/media/"+initialCover,404);
  const posted=await response(pub(d),201,{method:"POST",headers:jsonHeaders,body:JSON.stringify({name:"Pessoa fictícia do teste",phone:"81999900000",serviceId:"active",consent:true,requestedSlot:{date:tomorrow,time:"11:00"}})});
  assert.equal((await posted.json()).ok,true);
  const current=await (await response(settings,200,{headers:{cookie:`fisioapp_session=${tokens[i]}`}})).json();
  assert.equal(current.requests,1);assert.equal(current.profile.media.gallery[0].alt,made[4].alt);
  if(i===0){
    const id=current.profile.media.gallery[0].id;
    await response(settings,200,fixture(i,{action:"remove_media",revision:2,id}));
    await response(pub(d)+"/media/"+id,404);
  }
}
console.log("Vitrine: dois espaços, agenda ocupada/bloqueada, privacidade, mídia com confirmação, foto móvel, cartão social, troca, ordem, remoção imediata e solicitação testados.");
