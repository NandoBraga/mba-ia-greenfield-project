---
scope_type: phase
related_phases: [3]
status: decided
date: 2026-12-23
scope_description: "Armazenamento, upload de até 10 GB, processamento assíncrono e entrega de vídeos"
---

# Technical Decisions — Upload e Processamento de Vídeos

_Subprojects in scope:_

- `nestjs-project/` — NestJS 11.1.16, TypeORM 0.3.28 e PostgreSQL 17 para controle do upload, persistência, autorização e integração com o worker FFmpeg.
- `next-frontend/` — Next.js 16.2.6 e React 19.2.4 para iniciar e acompanhar a transferência via BFF e consumir a mídia autorizada.

O plano da fase 3 inclui rascunho inicial e entrega técnica da mídia. A edição, a publicação e a visibilidade pertencem à fase 4. A página pública de visualização pertence à fase 5.

A sessão por cookie no BFF e a geração de tipos a partir do OpenAPI continuam regidas pelas decisões [de autenticação](technical-decisions-phase-02-auth-frontend.md), [de fundação do frontend](technical-decisions-next-frontend-config-base.md) e [de tipagem](technical-decisions-next-frontend-openapi-typing.md). O navegador usa o BFF para o controle e o endpoint de objetos para os bytes. Entre containers da mesma stack, valem os nomes de serviço. Entre as stacks, o BFF usa `host.docker.internal:3000`.

Versões conferidas nos manifests e lockfiles. Context7 indisponível nesta sessão. As opções foram avaliadas com documentação oficial e a seleção de versões novas fica para o planejamento, incluindo a compatibilidade com o Node da imagem.

---

## TD-01: Provedor de armazenamento S3

**Scope:** Backend

**Capability:** Serviço de armazenamento de arquivos (vídeos e thumbnails)

**Context:** API e worker precisam compartilhar objetos privados, com multipart, leitura parcial e URLs pré-assinadas. O diagrama admite S3 ou MinIO.

**Options:**

### Option A: Amazon S3 como referência e serviço compatível em desenvolvimento

- Usa o AWS SDK v3 com endpoints configuráveis. Um serviço local roda no Compose e passa por uma prova de compatibilidade com o navegador e o worker.
- **Pros:** Desenvolvimento local repetível e contrato de produção baseado no S3.
- **Cons:** Diferenças de CORS, assinatura e limpeza multipart exigem verificação nos dois ambientes.

### Option B: Amazon S3 em todos os ambientes

- Usa buckets separados por ambiente, incluindo desenvolvimento e integração de mídia.
- **Pros:** Mesmo comportamento do provedor em todos os ambientes.
- **Cons:** Exige rede, credenciais e orçamento para cada ambiente de desenvolvimento.

**Recommendation:** Option A. Preserva o fluxo local do Compose e mantém S3 como referência. Antes de fixar a imagem local, verificar multipart, CORS com exposição de ETag, Range e limpeza de partes no candidato. MinIO Community é distribuído como código-fonte e o fabricante informa que o projeto comunitário deixou de ser mantido. [AWS SDK v3](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/migrate-s3.html) · [MinIO Community](https://github.com/minio/minio) · [Situação de manutenção](https://www.min.io/pricing)

**Decision:** A (Amazon S3 como referência e serviço compatível em desenvolvimento)
**Libraries:** @aws-sdk/client-s3, @aws-sdk/s3-request-presigner

---

## TD-02: Protocolo de upload e limite de tamanho

**Scope:** Cross-layer

**Capability:** Upload de vídeos com suporte a arquivos de até 10GB sem impacto na performance

**Context:** API e frontend precisam definir como transferir e retomar arquivos grandes. O limite deve ser comum ao contrato e validado pelo backend. Depende de TD-01.

**Options:**

### Option A: Multipart S3 direto com URLs pré-assinadas por parte

- O backend controla a sessão e a conclusão via BFF. O navegador envia as partes ao storage, acompanha o progresso e repete apenas as partes necessárias.
- **Pros:** Tira o tráfego pesado dos servidores web e permite paralelismo controlado.
- **Cons:** Exige conciliar partes, expiração e CORS entre frontend e storage.

### Option B: Serviço de upload dedicado com tus

- O frontend usa um cliente tus e o backend autoriza sessões. Um serviço dedicado recebe os bytes com retomada por offset e grava no storage.
- **Pros:** Protocolo padrão de retomada e cliente com lógica pronta.
- **Cons:** Introduz um serviço que recebe todo o tráfego e precisa interoperar com o rascunho e a fila.

**Recommendation:** Option A. Usar 10.000.000.000 bytes como interpretação proposta de 10 GB, validar tamanho declarado e partes efetivamente armazenadas antes de aceitar a conclusão e limitar partes e paralelismo. Assinar o endpoint que o navegador alcança e verificar CORS na origem real do frontend. O aceite precisa medir o fluxo com arquivo de 10 GB e carga simultânea sobre as APIs. [S3 multipart](https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpuoverview.html) · [CORS S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/cors.html) · [Protocolo tus 1.0](https://tus.io/protocols/resumable-upload)

**Decision:** A (Multipart S3 direto com URLs pré-assinadas por parte)
**Libraries:** —

---

## TD-03: Ciclo de vida do rascunho e da sessão de upload

**Scope:** Cross-layer

**Capability:** Pré-cadastro automático do vídeo como rascunho ao iniciar o upload

**Context:** O usuário precisa recuperar um rascunho mesmo se o navegador fechar. Estado de processamento e publicação têm ciclos distintos. Depende de TD-02.

**Options:**

### Option A: Rascunho persistente e sessão de upload com validade própria

- A API cria o rascunho vinculado ao canal autenticado antes de liberar o primeiro envio. O frontend pode retomar ou iniciar uma nova sessão no mesmo rascunho.
- **Pros:** Preserva a identidade do vídeo após falhas, expiração e reenvio.
- **Cons:** Exige conciliar sessões expiradas, partes órfãs e estados concorrentes.

### Option B: Rascunho temporário com a mesma validade da sessão

- A API cria um rascunho para cada tentativa. A interface mantém o vínculo durante a sessão e cria outro rascunho após expiração.
- **Pros:** Estado mais simples e limpeza com um prazo único.
- **Cons:** Perde continuidade do rascunho após expiração e pode exigir repetir o envio completo.

**Recommendation:** Option A. Distinguir publicação de transferência e processamento. Autorizar cada operação pelo canal proprietário, tornar início e conclusão repetíveis com resultado consistente e expirar partes incompletas sem remover o rascunho. [Ciclo de vida de multipart S3](https://docs.aws.amazon.com/AmazonS3/latest/userguide/abort-mpu.html)

**Decision:** A (Rascunho persistente e sessão de upload com validade própria)
**Libraries:** —

---

## TD-04: Fila durável e consistência da entrega ao worker

**Scope:** Backend

**Capability:** Serviço de processamento em segundo plano (filas)

**Context:** A confirmação do objeto e o processamento cruzam storage, banco e worker. Falhas ou entregas repetidas precisam produzir estados recuperáveis. Depende de TD-03.

**Options:**

### Option A: pg-boss com PostgreSQL existente

- Após a confirmação do objeto, o backend grava a transição e enfileira na mesma transação do PostgreSQL. Um worker em processo separado consome com tentativas limitadas.
- **Pros:** Evita outro serviço de dados e fecha a janela entre persistir o estado e enfileirar.
- **Cons:** Compartilha capacidade do banco e requer validar a integração transacional com TypeORM e a versão do Node.

### Option B: BullMQ com Redis e outbox no PostgreSQL

- A transação grava a transição e um evento na outbox. Um publicador entrega o evento ao BullMQ para consumo pelo worker.
- **Pros:** Isola carga de fila e aproveita a integração NestJS.
- **Cons:** Adiciona Redis, publicador e operação de dois stores.

**Recommendation:** Option A, condicionada à compatibilidade da versão com o Node do container e à prova de enfileiramento na mesma transação. Em ambas as opções, reconciliar conclusão no storage após falha no banco e proteger o worker contra reexecução. [pg-boss](https://github.com/timgit/pg-boss) · [Filas NestJS](https://docs.nestjs.com/techniques/queues)

**Decision:** A (pg-boss com PostgreSQL existente)
**Libraries:** pg-boss

---

## TD-05: Leitura da mídia e geração de thumbnail no worker

**Scope:** Backend

**Capability:** Transversal — covers: Processamento automático do vídeo após upload (extração de duração e metadados) | Geração automática de thumbnail a partir de um frame do vídeo

**Context:** O worker FFmpeg previsto no diagrama precisa sondar a mídia, extrair um frame e publicar resultados consistentes. Depende de TD-01 e TD-04.

**Options:**

### Option A: Arquivo temporário local com acesso aleatório

- O worker baixa para disco temporário limitado, extrai duração e metadados com ffprobe e gera a imagem com FFmpeg.
- **Pros:** Permite seek previsível e reaproveita o arquivo nas etapas do mesmo job.
- **Cons:** Consome disco e transfere o arquivo inteiro antes da análise.

### Option B: Leitura remota por HTTP Range

- O worker usa uma URL temporária do storage como fonte para as ferramentas e grava somente resultados e arquivos de saída necessários.
- **Pros:** Pode evitar transferir o original inteiro em sondagem e extração de frame.
- **Cons:** Dependência maior da rede, da expiração da URL e do comportamento de seek de cada formato.

**Recommendation:** Option A. Dimensionar disco e concorrência para o maior arquivo aceito e impor limites de CPU, tempo e memória no worker. Só marcar o vídeo como pronto após persistir duração, metadados e thumbnail. [ffprobe](https://ffmpeg.org/ffprobe.html) · [FFmpeg](https://ffmpeg.org/ffmpeg.html)

**Decision:** A (Arquivo temporário local com acesso aleatório)
**Libraries:** FFmpeg

---

## TD-06: Identidade estável e URL do vídeo

**Scope:** Cross-layer

**Capability:** URL única por vídeo, sem conflito com outros vídeos

**Context:** O identificador usado pelo frontend precisa permanecer resolvível após reenvios e futuras edições. URLs temporárias de mídia têm outro ciclo de vida.

**Options:**

### Option A: Identificador opaco gerado na criação do rascunho

- A API gera um UUID, persiste a unicidade e o devolve no contrato. O frontend compõe o endereço lógico com esse identificador.
- **Pros:** Identidade independente de título, canal e nome no storage.
- **Cons:** Endereço menos legível.

### Option B: Slug global atribuído na criação

- A API reserva um slug único, com sufixo para colisão, e o frontend usa esse slug no endereço.
- **Pros:** Endereço mais legível.
- **Cons:** Requer regra de reserva e sufixo quando o rascunho ainda não tem título.

**Recommendation:** Option A. Reservar o endereço lógico no rascunho com unicidade no banco, emitir URLs de mídia separadas e manter a identificação desvinculada da autorização.

**Decision:** A (Identificador opaco gerado na criação do rascunho)
**Libraries:** —

---

## TD-07: Formato entregue para reprodução progressiva

**Scope:** Cross-layer

**Capability:** Reprodução via streaming (sem necessidade de download completo)

**Context:** O navegador precisa reproduzir e buscar trechos. O formato escolhido vincula o trabalho do FFmpeg ao player. Depende de TD-05.

**Options:**

### Option A: MP4 compatível com o navegador via HTTP Range

- O worker produz MP4 H.264/AAC com índice inicial, reaproveitando streams compatíveis por remux e transcodificando os formatos de entrada aceitos quando necessário. O frontend usa o player nativo com URL autorizada.
- **Pros:** Permite início progressivo e seek com um único objeto de reprodução.
- **Cons:** Qualidade única e custo de transcodificação para entradas incompatíveis.

### Option B: HLS segmentado

- O worker produz manifesto e segmentos. O frontend precisa suportar HLS nativo ou via player e manter o acesso autorizado aos segmentos.
- **Pros:** Permite adaptar a qualidade quando há múltiplas versões.
- **Cons:** Aumenta processamento, número de objetos e complexidade do player e da autorização.

**Recommendation:** Option A. Confirma o requisito de reprodução progressiva com custo operacional menor. Definir os formatos aceitos, validar reprodução antecipada e seek com `206 Partial Content` e medir a transcodificação do maior arquivo representativo. [FFmpeg Formats](https://ffmpeg.org/ffmpeg-formats.html) · [HTTP Range](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Range_requests)

**Decision:** A (MP4 compatível com o navegador via HTTP Range)
**Libraries:** —

---

## TD-08: Artefato de download e política de acesso

**Scope:** Cross-layer

**Capability:** Download do vídeo pelo usuário

**Context:** O frontend precisa distinguir a reprodução do download. A API autoriza o acesso ao rascunho antes de emitir o endereço temporário. Depende de TD-01 e TD-07.

**Options:**

### Option A: Download do original enviado

- O proprietário baixa o original por URL temporária com disposição de anexo. O player usa a mídia de reprodução autorizada.
- **Pros:** Preserva arquivo, qualidade e formato escolhidos pelo usuário.
- **Cons:** Pode reter dois objetos grandes quando a reprodução exige derivado.

### Option B: Download do MP4 de reprodução

- O proprietário baixa a versão preparada para o player com disposição de anexo.
- **Pros:** Permite manter somente o derivado após encerrar a necessidade de processamento do original.
- **Cons:** O arquivo baixado pode diferir em formato, qualidade ou metadados e depende da conclusão do processamento.

**Recommendation:** Option A. Propor o download do original para o proprietário do rascunho, com URL pré-assinada de validade curta e nome de arquivo adequado. A política de acesso posterior à publicação fica para a fase 4. [S3 GetObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html)

**Decision:** A (Download do original enviado)
**Libraries:** —

---

## Decisions Summary

| ID | Scope | Decision | Recommendation | Choice |
|---|---|---|---|---|
| TD-01 | Backend | Provedor de armazenamento S3 | A (Amazon S3 como referência e serviço compatível em desenvolvimento) | A (Amazon S3 como referência e serviço compatível em desenvolvimento) |
| TD-02 | Cross-layer | Protocolo de upload e limite de tamanho | A (Multipart S3 direto com URLs pré-assinadas por parte) | A (Multipart S3 direto com URLs pré-assinadas por parte) |
| TD-03 | Cross-layer | Ciclo de vida do rascunho e da sessão de upload | A (Rascunho persistente e sessão de upload com validade própria) | A (Rascunho persistente e sessão de upload com validade própria) |
| TD-04 | Backend | Fila durável e consistência da entrega ao worker | A (pg-boss com PostgreSQL existente) | A (pg-boss com PostgreSQL existente) |
| TD-05 | Backend | Leitura da mídia e geração de thumbnail no worker | A (Arquivo temporário local com acesso aleatório) | A (Arquivo temporário local com acesso aleatório) |
| TD-06 | Cross-layer | Identidade estável e URL do vídeo | A (Identificador opaco gerado na criação do rascunho) | A (Identificador opaco gerado na criação do rascunho) |
| TD-07 | Cross-layer | Formato entregue para reprodução progressiva | A (MP4 compatível com o navegador via HTTP Range) | A (MP4 compatível com o navegador via HTTP Range) |
| TD-08 | Cross-layer | Artefato de download e política de acesso | A (Download do original enviado) | A (Download do original enviado) |
