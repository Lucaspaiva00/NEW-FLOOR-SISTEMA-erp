import test from "node:test";
import assert from "node:assert/strict";
import {contaEmailGerenciada,copiaOcultaSba} from "../src/services/emailUsuario.service";
const usuario={email:"luis@sba.example.com",nome:"Luis"};
const env={SMTP_EMPRESA_2_HOST:"smtp.example.com",SMTP_EMPRESA_2_USER:usuario.email,SMTP_EMPRESA_2_PASS:"credencial-de-teste",SMTP_EMPRESA_2_PORT:"587",SMTP_USER:"atendimento@newfloor.example.com"};
test("Conta gerenciada usa credenciais da empresa e remetente exato do usuário",()=>{
 assert.deepEqual(contaEmailGerenciada(usuario,2,env),{email:usuario.email,nome:"Luis",host:"smtp.example.com",port:587,senha:env.SMTP_EMPRESA_2_PASS});
});
test("Não reutiliza credenciais globais nem de outro tenant",()=>{
 assert.equal(contaEmailGerenciada(usuario,3,env),undefined);
 assert.equal(contaEmailGerenciada(usuario,2,{SMTP_USER:env.SMTP_USER,SMTP_PASS:"outra"}),undefined);
});
test("Bloqueia remetente não autorizado e configuração incompleta",()=>{
 assert.throws(()=>contaEmailGerenciada({...usuario,email:"outra@example.com"},2,env),/não foi autorizado/);
 assert.throws(()=>contaEmailGerenciada(usuario,2,{...env,SMTP_EMPRESA_2_PASS:""}),/administração/);
 assert.throws(()=>contaEmailGerenciada(usuario,2,{...env,SMTP_EMPRESA_2_PORT:"25"}),/porta/);
});

test("CCO aplica apenas ao remetente SBA configurado e a um destino corporativo único",()=>{
 const email="remetente@sbaserralheria.com.br", destino="financeiro@sbaserralheria.com.br";
 const cfg={EMAIL_SBA_CCO_REMETENTE:email,EMAIL_SBA_CCO_DESTINATARIO:destino};
 assert.equal(copiaOcultaSba(email.toUpperCase(),2,cfg),destino);
 assert.equal(copiaOcultaSba(email,1,cfg),undefined);
 assert.equal(copiaOcultaSba(email,3,cfg),undefined);
 assert.equal(copiaOcultaSba("outro@sbaserralheria.com.br",2,cfg),undefined);
 assert.equal(copiaOcultaSba(email,2,{}),undefined);
 assert.equal(copiaOcultaSba(email,2,{...cfg,EMAIL_SBA_CCO_DESTINATARIO:destino+",outro@example.com"}),undefined);
});
