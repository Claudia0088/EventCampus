const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');
const root=path.resolve(__dirname,'..');
const pages=['index.html','pages/connexion.html','pages/inscription.html','pages/evenements.html','pages/evenement-detail.html','pages/espace-user.html','pages/espace-moderator.html','pages/espace-admin.html','pages/mon-espace.html'];
test('all MVP page links and local scripts/styles lead to existing nonempty files',()=>{
    for(const page of pages){
        const file=path.join(root,page),html=fs.readFileSync(file,'utf8');
        for(const match of html.matchAll(/(?:href|src)="([^"#][^"]*)"/g)){
            const target=new URL(match[1],pathToFileURL(file));
            if(target.protocol!=='file:')continue;
            const dest=fileURLToPath(target);
            assert.ok(fs.existsSync(dest),`${page} -> ${match[1]}`);
            assert.ok(fs.statSync(dest).size>0,`${page} -> empty file ${match[1]}`);
        }
    }
});
test('API helper loads before each page API client',()=>{
    for(const page of pages){
        const html=fs.readFileSync(path.join(root,page),'utf8');
        const helper=html.search(/<script src="(?:\.\.\/)?js\/api\.js" defer><\/script>/);
        const client=html.search(/<script src="(?:\.\.\/)?js\/header\.js" defer><\/script>/);
        assert.ok(helper>=0,`${page}: missing API helper`);
        assert.ok(client>helper,`${page}: API helper must load before header`);
    }
});
test('all role navigation anchors lead to existing sections',()=>{
    for(const page of pages.filter(page=>page.includes('espace-'))){
        const html=fs.readFileSync(path.join(root,page),'utf8');
        for(const match of html.matchAll(/href="#([^"]+)"/g))assert.ok(html.includes(`id="${match[1]}"`),`${page}: ${match[1]}`);
    }
});
