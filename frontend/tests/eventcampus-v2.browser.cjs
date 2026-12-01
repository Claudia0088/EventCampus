/* Isolated MVP tests and explicitly labelled simulated captures. No real API mutation. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startBrowser, delay } = require('./helpers/chrome.cjs');
const { installFixtures } = require('./helpers/v2-fixtures.cjs');
async function main() {
    const browser = await startBrowser(), fixture = await installFixtures(browser);
    const { send, evaluate, until } = browser;
    const output=path.resolve(__dirname,'../../docs/eventcampus-v2-captures');fs.mkdirSync(output,{recursive:true});
    const checks=[],exceptions=[],screenshots=[];
    browser.on(event=>{if(event.method==='Runtime.exceptionThrown')exceptions.push(event.params.exceptionDetails.exception?.description||event.params.exceptionDetails.text);});
    const record=message=>{checks.push(message);console.log('PASS '+message);};
    async function hostUntil(predicate) { for (let i=0;i<150;i++) { if(predicate())return;await delay(20); } throw new Error('Fixture request did not arrive'); }
    async function open(page,role='USER',width=1440,reset=true) {
        if(reset)fixture.reset(role);else fixture.state.role=role;
        await send('Emulation.setDeviceMetricsOverride',{width,height:1100,deviceScaleFactor:1,mobile:false});
        await send('Page.navigate',{url:new URL(page,'http://localhost/EventCampus/frontend/').href});
        const destination = page.includes('mon-espace') ? `espace-${role.toLowerCase()}.html` : page.split('?')[0];
        await until(`document.readyState === "complete" && location.pathname.endsWith(${JSON.stringify(destination)}) && !!document.getElementById("siteHeader")`);
        await until('window.EventCampusSession && document.querySelector("#siteNavigation").getAttribute("aria-busy") === "false"');
        await evaluate('document.fonts.ready.then(()=>true)');
        if(page.includes('espace-user'))await until('document.getElementById("registrationsContainer").getAttribute("aria-busy") === "false" && document.getElementById("overviewPending").textContent !== "—"');
        if(page.includes('moderator'))await until('document.getElementById("pendingEvents").getAttribute("aria-busy") === "false"');
        if(page.includes('admin'))await until('document.getElementById("adminStats").getAttribute("aria-busy") === "false"');
        await delay(50);
    }
    async function capture(name,target=null) {
        if(target)await evaluate(`document.querySelector(${JSON.stringify(target)}).scrollIntoView({block:'start',behavior:'instant'})`);else await evaluate('scrollTo({top:0,behavior:"instant"})');
        await evaluate(`(() => { let label=document.getElementById('isolatedCaptureLabel');if(!label){label=document.createElement('div');label.id='isolatedCaptureLabel';label.style.cssText='position:fixed;bottom:8px;left:8px;right:8px;z-index:2147483647;background:#10172E;color:white;padding:8px 12px;border:1px solid #C4B5FD;border-radius:6px;font:12px Arial;text-align:center;pointer-events:none';document.body.append(label);}label.textContent='SIMULATION ISOLÉE · Données fictives de test · Aucun compte, billet ou QR réel';})()`);
        await delay(80);
        await evaluate('document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().iterations)).forEach(animation => animation.finish())');
        const png=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
        const filename=name+'-simulation.png';fs.writeFileSync(path.join(output,filename),Buffer.from(png.data,'base64'));screenshots.push(filename);
    }
    const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
    const submit=id=>evaluate(`document.getElementById(${JSON.stringify(id)}).requestSubmit()`);
    const fillForm=(id,values)=>evaluate(`(() => {const form=document.getElementById(${JSON.stringify(id)});for(const [name,value] of Object.entries(${JSON.stringify(values)})){form.elements[name].value=value;form.elements[name].dispatchEvent(new Event('input',{bubbles:true}));}})()`);
    try {
        for(const [page,role,name] of [['pages/evenements.html','USER','catalogue'],['pages/evenement-detail.html?id=41','USER','details'],['pages/espace-user.html','USER','user'],['pages/espace-moderator.html','MODERATOR','moderator'],['pages/espace-admin.html','ADMIN','admin']]) {
            for(const width of [375,768,1440]) {
                await open(page,role,width);
                if(name==='catalogue')await until('document.querySelectorAll("#eventsContainer article").length === 3');
                if(name==='details')await until('!document.getElementById("detailBooking").hidden');
                const issues=await evaluate(`(() => {const errors=[];if(document.documentElement.scrollWidth>innerWidth)errors.push('horizontal overflow');const ids=[...document.querySelectorAll('[id]')].map(node=>node.id);if(new Set(ids).size!==ids.length)errors.push('duplicate IDs');for(const input of document.querySelectorAll('input,select,textarea')){if(!input.labels?.length&&!input.getAttribute('aria-label'))errors.push('missing label '+input.id);}for(const button of document.querySelectorAll('button')){if(button.checkVisibility()&&(!button.textContent.trim()&&!button.getAttribute('aria-label')))errors.push('unnamed button');}return errors;})()`);
                assert.deepEqual(issues,[],`${name}/${width}`);
                assert.equal(await evaluate('/[\\p{L}]\\?[\\p{L}]/u.test(document.body.innerText)'), false, `${name}/${width}: corrupted text encoding`);
                await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
                assert.equal(await evaluate('getComputedStyle(document.querySelector(".ec-button")||document.querySelector("a")).transitionDuration'),'0s');
                await send('Emulation.setEmulatedMedia',{features:[]});
                if(width===375&&name!=='catalogue'&&name!=='details') {
                    await click('#menuToggle');assert.equal(await evaluate('document.getElementById("menuToggle").getAttribute("aria-expanded")'),'true');
                    assert.ok(await evaluate('document.getElementById("dashboardNavigation").checkVisibility()'));
                    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
                    assert.equal(await evaluate('document.getElementById("menuToggle").getAttribute("aria-expanded")'),'false');
                }
                await capture(`${name}-${width}`);
                record(`${name}/${width}: labels, IDs, no overflow, reduced motion, responsive navigation`);
            }
        }
        await open('pages/evenements.html');await until('document.querySelectorAll("#eventsContainer article").length === 3');
        assert.equal(await evaluate('document.querySelector("#event-41 [data-register-event]").textContent'),'Déjà inscrit');
        await click('#event-41 [data-register-event]');assert.equal(fixture.state.calls.filter(call=>call.key.startsWith('POST')).length,0);
        fixture.state.full=true;await evaluate('window.EventCampusRegistrations.refresh()');
        assert.equal(await evaluate('document.querySelector("#event-42 [data-register-event]").textContent'),'Complet');
        assert.equal(await evaluate('document.querySelector("#event-43 [data-register-event]").textContent'),'Fermé');
        await evaluate('document.getElementById("eventSearch").value="Atelier";document.getElementById("eventSearch").dispatchEvent(new Event("input"))');
        assert.equal(await evaluate('document.querySelectorAll("#eventsContainer article").length'),1);
        assert.ok(await evaluate('!document.getElementById("event-44")'));
        record('Catalogue: mixed numeric/text IDs, duplicate disabled, full versus closed, search, unpublished hidden');

        await open('pages/evenement-detail.html?id=044');await until('document.getElementById("detailMessage").getAttribute("data-state") === "error"');
        assert.ok(await evaluate('document.getElementById("detailMessage").textContent.includes("introuvable")'));
        await open('pages/evenement-detail.html?id=abc');await until('document.getElementById("detailMessage").getAttribute("data-state") === "error"');
        assert.ok(await evaluate('document.getElementById("detailMessage").textContent.includes("invalide")'));
        await open('pages/evenement-detail.html?id=42');await until('document.querySelector("#detailBooking button")?.textContent === "S’inscrire"');
        fixture.state.hold=true;
        await click('#detailBooking button');await until('document.querySelector("#detailBooking button").disabled');
        await click('#detailBooking button');assert.equal(fixture.state.calls.filter(call=>call.key==='POST /api/user/events/42/registrations').length,1);
        await fixture.release();await until('document.querySelector("#detailBooking button").textContent === "Déjà inscrit"');
        assert.ok(await evaluate('document.getElementById("registrationActionMessage").textContent.includes("Inscription réussie !")'));
        assert.equal(fixture.state.mine.filter(item=>String(item.event.idEvent)==='42').length,1);
        record('Details: invalid ID, unpublished/not found, single registration, real response confirmation and refreshed membership');

        await open('pages/espace-user.html','USER',1440,false);await capture('billets-1440','#inscriptions');
        assert.equal(await evaluate('document.querySelectorAll("#registrationsContainer article").length'),2);
        fixture.state.availabilityError=true;await evaluate('EventCampusRegistrations.refresh()');
        assert.equal(await evaluate('document.querySelectorAll("#registrationsContainer article").length'),2);
        fixture.state.mineError=true;await evaluate('EventCampusRegistrations.refresh()');
        assert.equal(await evaluate('document.querySelectorAll("#registrationsContainer article").length'),2);
        assert.equal(await evaluate('document.getElementById("registrationsMessage").getAttribute("data-state")'),'error');
        fixture.state.mineError=false;fixture.state.malformedMine=true;await evaluate('EventCampusRegistrations.refresh()');
        assert.equal(await evaluate('document.querySelectorAll("#registrationsContainer article").length'),2);
        fixture.state.malformedMine=false;fixture.state.availabilityError=false;await evaluate('EventCampusRegistrations.refresh()');
        await click('[data-qr-registration="501"]');await until('document.getElementById("registrationQrStatus").textContent.includes("aucun QR")');
        assert.ok(await evaluate('document.getElementById("registrationQrImage").hidden'));
        await capture('qr-dialogue-1440');await click('#registrationQrClose');
        await until('document.activeElement.getAttribute("data-qr-registration") === "501" || document.activeElement.id === "registrationsMessage"');
        await until('EventCampusRegistrations.snapshot().fresh && !EventCampusRegistrations.snapshot().loading');
        await click('[data-cancel-registration="501"]');await until('document.getElementById("registrationCancelDialog").open');fixture.state.hold=true;await submit('registrationCancelForm');await submit('registrationCancelForm');
        await hostUntil(()=>fixture.state.held.length===1);
        assert.equal(fixture.state.calls.filter(call=>call.key==='PATCH /api/user/registrations/501/cancel').length,1);
        await fixture.release();await until('!document.getElementById("registrationCancelDialog").open');
        assert.equal(fixture.state.mine.find(item=>String(item.idRegistration)==='501').status,'CANCELLED');
        await until('document.querySelector("#event-41 [data-register-event]").textContent === "S’inscrire"');
        assert.equal(await evaluate('document.querySelector("#event-41 [data-register-event]").textContent'),'S’inscrire');
        record('Tickets: availability independent, HTTP/JSON errors preserve displayed data, private QR error and focus, cancellation lock and refresh');
        await open('pages/espace-user.html','USER',375);await capture('billets-375','#inscriptions');
        await fillForm('eventProposalForm',{title:'Idée — test isolé',description:'Une proposition fictive uniquement en test.',eventDate:'2099-12-10',eventTime:'15:00',location:'Lieu fictif',capacity:'12',idCategory:'11'});
        await submit('eventProposalForm');await until('document.querySelectorAll("#myProposalsContainer article").length === 2');
        assert.equal(await evaluate('document.getElementById("overviewPending").textContent'),'2');
        await capture('propositions-user-375','#propositions');record('Student proposals: actual field contract, simulated submission, refreshed list and pending count');

        // Real storage event between same-origin browsing contexts, still under API interception.
        await evaluate(`new Promise(resolve=>{const frame=document.createElement('iframe');frame.id='syncFixture';frame.src='espace-user.html';frame.onload=resolve;document.body.append(frame);})`);
        await until('document.getElementById("syncFixture").contentWindow.EventCampusRegistrations?.snapshot().fresh');
        fixture.state.mine[0].status='CANCELLED';fixture.state.mine[0].cancellable=false;fixture.state.mine[0].qrEligible=false;
        await evaluate('document.getElementById("syncFixture").contentWindow.localStorage.setItem("eventcampus:refresh",String(Date.now()))');
        await until('EventCampusRegistrations.snapshot().items[0].status === "CANCELLED"');
        await evaluate('document.getElementById("syncFixture").remove()');record('Synchronization: actual storage event revalidates another same-origin context without storing private data');

        await open('pages/espace-moderator.html','MODERATOR');await capture('propositions-moderator-1440','#evenements');
        await click('#pendingEvents .approve-button');fixture.state.hold=true;await submit('moderationConfirmForm');await submit('moderationConfirmForm');
        await hostUntil(()=>fixture.state.held.length===1);
        assert.equal(fixture.state.calls.filter(call=>call.key==='PATCH /api/moderator/events/44/approve').length,1);
        await fixture.release();await until('!document.getElementById("moderationConfirmDialog").open');assert.equal(fixture.state.events[3].status,'PUBLIE');
        await open('pages/espace-moderator.html','MODERATOR');fixture.state.malformedMutation=true;await click('#pendingEvents .reject-button');await submit('moderationConfirmForm');
        await until('document.getElementById("moderationConfirmStatus").textContent.includes("JSON")');assert.ok(await evaluate('document.getElementById("moderationConfirmDialog").open'));
        fixture.state.malformedMutation=false;await submit('moderationConfirmForm');await until('!document.getElementById("moderationConfirmDialog").open');assert.equal(fixture.state.events[3].status,'REFUSE');
        record('Moderator: approve/reject, native confirmation, double guard, JSON error without false success');
        await evaluate('document.getElementById("scanEvent").value="41";document.getElementById("scanEvent").dispatchEvent(new Event("change"));document.getElementById("scanAlternative").open=true');
        await capture('scanner-1440','#scanner');
        const photo=`(() => {const transfer=new DataTransfer();transfer.items.add(new File(['Test sans QR réel'],'fixture.png',{type:'image/png'}));document.getElementById('scanImage').files=transfer.files;document.getElementById('scanImageForm').requestSubmit();})()`;
        await evaluate(photo);await until('document.getElementById("scanStatus").textContent.includes("déjà enregistrée")');
        const scanCall=fixture.state.calls.find(call=>call.key==='POST /api/check-in/scan-image');
        assert.ok(Object.entries(scanCall.headers).some(([key,value])=>key.toLowerCase()==='x-eventcampus-scan'&&value==='1'));
        fixture.state.scannerInvalid=true;await evaluate(photo);await until('document.getElementById("scanStatus").textContent.includes("invalide")');
        record('Scanner: photo fallback, security header, already-used feedback and rejection of invalid result');

        await open('pages/espace-admin.html','ADMIN');await capture('utilisateurs-1440','#utilisateurs');await capture('categories-1440','#categories');
        await click('#adminUsers tr:first-child button');fixture.state.hold=true;await evaluate('document.getElementById("userRoleSelect").value="MODERATOR"');await submit('userActionForm');await submit('userActionForm');
        await hostUntil(()=>fixture.state.held.length===1);
        assert.equal(fixture.state.calls.filter(call=>call.key==='PATCH /api/admin/users/1/role').length,1);
        await fixture.release();await until('!document.getElementById("userActionDialog").open');assert.equal(fixture.state.users[0].role,'MODERATOR');
        await until('!document.getElementById("addCategory").disabled && document.getElementById("adminMessage").textContent.includes("Compte modifié")');
        await click('#addCategory');await until('document.getElementById("categoryDialog").open');await evaluate('document.getElementById("categoryName").value="Initiatives — test";document.getElementById("categoryDescription").value="Catégorie fictive"');await submit('categoryForm');await until('!document.getElementById("categoryDialog").open');
        await until('document.querySelectorAll("#adminCategories article").length === 4 && !document.getElementById("addCategory").disabled');
        assert.equal(fixture.state.categories.length,4);
        await evaluate('document.querySelectorAll("#adminCategories article")[3].querySelector("button").click()');await evaluate('document.getElementById("categoryName").value="Initiatives modifiées — test"');await submit('categoryForm');await until('!document.getElementById("categoryDialog").open');
        await until('document.getElementById("adminCategories").textContent.includes("Initiatives modifiées") && !document.getElementById("addCategory").disabled');
        assert.equal(fixture.state.categories[3].name,'Initiatives modifiées — test');
        await evaluate('document.querySelectorAll("#adminCategories article")[0].querySelectorAll("button")[1].click()');await until('document.getElementById("adminMessage").textContent.includes("utilisée")');assert.ok(await evaluate('!document.getElementById("categoryDialog").open'));
        await evaluate('document.querySelectorAll("#adminCategories article")[3].querySelectorAll("button")[1].click()');await until('document.getElementById("categoryDialog").open');await submit('categoryForm');await until('!document.getElementById("categoryDialog").open');assert.equal(fixture.state.categories.length,3);
        record('Admin: role change, confirmations, double guard, category create/edit/delete and in-use refusal');
        for(const role of ['USER','MODERATOR','ADMIN']){await open('pages/mon-espace.html',role);await until(`location.pathname.endsWith('espace-${role.toLowerCase()}.html')`);}
        record('Role entry: mon-espace redirects according to the authenticated session for all three roles');
        assert.deepEqual(fixture.state.unknown,[]);assert.deepEqual(exceptions,[]);
        fs.writeFileSync(path.join(output,'validation-isolee.json'),JSON.stringify({checks,screenshots,javaScriptExceptions:exceptions,realApiRequests:0,data:'ALL CAPTURES USE TEST FIXTURES. NO REAL QR.',backendValidated:false},null,2)+'\n');
        console.log(`PASS ${checks.length} groups, ${screenshots.length} simulated screenshots`);
    }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
