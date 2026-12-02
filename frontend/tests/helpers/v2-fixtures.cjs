/* Test-only API fixtures. Every API request is intercepted; nothing reaches Spring/MySQL. */
function initialState() {
    const events = [
        { idEvent: 41, title: 'Rencontres créatives — simulation', description: 'Une rencontre fictive pour vérifier les cartes, les billets et les détails.\nCes données restent dans les tests.', eventDate: '2099-11-16', eventTime: '14:00:00', location: 'Auditorium de simulation', idCategory: 11, categoryName: 'Culture', capacity: 40, status: 'PUBLIE', image: '/frontend/images/events/soiree-culturelle.svg' },
        { idEvent: '42', title: 'Atelier des possibles — simulation', description: 'Une activité fictive réservée aux tests isolés.', eventDate: '2099-11-17', eventTime: '10:00:00', location: 'Studio de simulation', idCategory: 12, categoryName: 'Formation', capacity: 20, status: 'PUBLIE' },
        { idEvent: 43, title: 'Rencontre passée — simulation', description: 'Exemple de fermeture après la date.', eventDate: '2000-01-01', eventTime: '10:00:00', location: 'Lieu fictif', idCategory: 13, categoryName: 'Sport', capacity: 10, status: 'PUBLIE' },
        { idEvent: 44, title: 'Proposition à examiner — simulation', description: 'Proposition fictive non publique.', eventDate: '2099-12-10', eventTime: '16:00:00', location: 'Salle fictive', idCategory: 11, categoryName: 'Culture', capacity: 30, status: 'EN_ATTENTE' }
    ];
    return { role: 'USER', events, mine: [{ idRegistration: '501', event: events[0], status: 'REGISTERED', qrEligible: true, cancellable: true }],
        categories: [{ idCategory:11,name:'Culture',description:'Rencontres et découvertes' },{idCategory:12,name:'Formation',description:'Apprendre autrement'},{idCategory:13,name:'Sport',description:'Bouger ensemble'}],
        users: [{idUser:1,firstName:'Camille',lastName:'Simulation',email:'camille@example.org',role:'USER',status:'ACTIVE'},{idUser:2,firstName:'Alex',lastName:'Simulation',email:'alex@example.org',role:'MODERATOR',status:'ACTIVE'},{idUser:3,firstName:'Sam',lastName:'Simulation',email:'sam@example.org',role:'ADMIN',status:'ACTIVE'}],
        mineError: false, availabilityError: false, malformedMine: false, full: false, hold: false, held: [], calls: [], unknown: [], malformedMutation: false };
}
async function installFixtures(browser) {
    let state = initialState();
    const reply = (requestId, status, data, raw = false) => browser.send('Fetch.fulfillRequest', {
        requestId,responseCode:status,responseHeaders:[{name:'Content-Type',value:'application/json'},{name:'Access-Control-Allow-Origin',value:'http://localhost'},{name:'Access-Control-Allow-Credentials',value:'true'},{name:'Access-Control-Allow-Headers',value:'content-type,accept,x-eventcampus-scan,x-eventcampus-report'},{name:'Access-Control-Allow-Methods',value:'GET,POST,PATCH,DELETE,OPTIONS'}],body:Buffer.from(raw ? data : JSON.stringify(data)).toString('base64')
    });
    const process = async params => {
        const request=params.request, pathname=new URL(request.url).pathname, key=request.method+' '+pathname;
        if(request.method==='OPTIONS') return reply(params.requestId,200,{});
        if (!params.replayed) state.calls.push({key,body:request.postData,headers:request.headers});
        if(state.hold && !['GET','HEAD'].includes(request.method)){state.held.push(params);return;}
        const respond=(status,data,raw=false)=>reply(params.requestId,status,data,raw);
        if(request.method==='GET' && pathname==='/api/auth/me') return respond(state.role ? 200 : 401,{role:state.role,firstName:'Camille',lastName:'Simulation',email:'camille@example.org'});
        if(key==='GET /api/events') return respond(200,state.events);
        if(key==='GET /api/events/availability') return state.availabilityError ? respond(503,{message:'Disponibilités en panne — test'}) : respond(200,state.events.filter(event=>event.status==='PUBLIE').map(event=>({idEvent:String(event.idEvent),capacity:event.capacity,remaining:state.full||event.idEvent===43?0:event.capacity-state.mine.filter(item=>String(item.event.idEvent)===String(event.idEvent)&&item.status==='REGISTERED').length,open:event.idEvent!==43})));
        if(key==='GET /api/user/registrations/mine') return state.mineError ? respond(500,{message:'Billets en panne — test'}) : state.malformedMine ? respond(200,'{',true) : respond(200,state.mine);
        if(key==='GET /api/user/events/categories') return respond(200,state.categories);
        if(key==='GET /api/user/events/mine') return respond(200,state.events.filter(event=>['44','45'].includes(String(event.idEvent))));
        if(key==='POST /api/user/events') {
            const data=JSON.parse(request.postData);state.events.push({...data,idEvent:45,status:'EN_ATTENTE',categoryName:'Culture'});return respond(201,{message:'Proposition reçue — test'});
        }
        const register=pathname.match(/^\/api\/user\/events\/(\d+)\/registrations$/);
        if(register&&request.method==='POST'){
            if(state.mine.some(item=>String(item.event.idEvent)===register[1]&&item.status==='REGISTERED')) return respond(409,{message:'Déjà inscrit — test'});
            if(state.full) return respond(409,{message:'Complet — test'});
            state.mine.push({idRegistration:502,event:state.events.find(event=>String(event.idEvent)===register[1]),status:'REGISTERED',qrEligible:true,cancellable:true});return respond(201,{message:'Inscription réussie !'});
        }
        const cancel=pathname.match(/^\/api\/user\/registrations\/(\d+)\/cancel$/);
        if(cancel&&request.method==='PATCH') {const item=state.mine.find(item=>String(item.idRegistration)===cancel[1]);item.status='CANCELLED';item.qrEligible=false;item.cancellable=false;return respond(200,{message:'Annulation confirmée — test'});}
        if(/\/qr-code$/.test(pathname))return respond(503,{message:'Simulation de capture : aucun QR réel chargé. Aucun code scannable n’est généré.'});
        if(key==='GET /api/moderator/events/pending')return respond(200,state.events.filter(event=>event.status==='EN_ATTENTE').map(event=>({event,creator:{idUser:1,firstName:'Camille',lastName:'Simulation'}})));
        if(key==='GET /api/moderator/events/stats')return respond(200,{total:state.events.length,pending:state.events.filter(event=>event.status==='EN_ATTENTE').length,published:state.events.filter(event=>event.status==='PUBLIE').length,rejected:state.events.filter(event=>event.status==='REFUSE').length});
        const decision=pathname.match(/^\/api\/moderator\/events\/(\d+)\/(approve|reject)$/);
        if(decision&&request.method==='PATCH'){
            if(state.malformedMutation)return respond(200,'{',true);
            state.events.find(event=>String(event.idEvent)===decision[1]).status=decision[2]==='approve'?'PUBLIE':'REFUSE';return respond(200,{message:'Décision enregistrée — test'});
        }
        if(key==='GET /api/moderator/reports') return respond(200,{items:[],totalPages:0,totalElements:0});
        if(key==='GET /api/check-in/events') return respond(200,[{idEvent:41,title:state.events[0].title,eventDate:new Date().toISOString().slice(0,10)}]);
        if(pathname.startsWith('/api/check-in/scan'))return respond(200,state.scannerInvalid ? {} : {code:'ALREADY_USED',message:'Simulation : présence déjà enregistrée.',student:'Camille Simulation',scannedAt:'2026-11-13T10:00:00'});
        if(key==='GET /api/admin/dashboard')return respond(200,{stats:{totalUsers:state.users.length,userAccounts:1,moderatorAccounts:1,adminAccounts:1,totalEvents:state.events.length,publishedEvents:state.events.filter(event=>event.status==='PUBLIE').length,pendingEvents:state.events.filter(event=>event.status==='EN_ATTENTE').length},users:state.users,categories:state.categories,events:state.events.map(event=>({...event,creatorName:'Camille Simulation'}))});
        if(/^\/api\/admin\/categories\/\d+\/deletion-check$/.test(pathname))return respond(200,{deletable:!state.events.some(event=>String(event.idCategory)===pathname.split('/').at(-2)),message:'Catégorie utilisée : suppression refusée — test'});
        const user=pathname.match(/^\/api\/admin\/users\/(\d+)\/(role|status)$/);
        if(user&&request.method==='PATCH') {if(state.malformedMutation)return respond(200,'{',true);Object.assign(state.users.find(item=>String(item.idUser)===user[1]),JSON.parse(request.postData));return respond(200,{message:'Compte modifié — test'});}
        if(pathname.startsWith('/api/admin/categories')&&request.method!=='GET') {
            if(state.malformedMutation)return respond(200,'{',true);
            const categoryId=pathname.split('/').at(-1);
            if(request.method==='POST')state.categories.push({...JSON.parse(request.postData),idCategory:14});
            if(request.method==='PATCH')Object.assign(state.categories.find(item=>String(item.idCategory)===categoryId),JSON.parse(request.postData));
            if(request.method==='DELETE')state.categories=state.categories.filter(item=>String(item.idCategory)!==categoryId);
            return respond(200,{message:'Catégorie enregistrée — test'});
        }
        state.unknown.push(key);return respond(503,{message:'Route non prévue dans la fixture.'});
    };
    browser.on(event=>{if(event.method==='Fetch.requestPaused')process(event.params).catch(error=>{state.unknown.push(error.message);reply(event.params.requestId,500,{message:'Erreur fixture'}).catch(()=>{});});});
    await browser.send('Fetch.enable',{patterns:[{urlPattern:'*/api/*'}]});
    return {get state(){return state;},reset(role='USER'){state=initialState();state.role=role;return state;},async release(){state.hold=false;for(const item of state.held.splice(0))await process({...item,replayed:true});}};
}
module.exports={installFixtures,initialState};
