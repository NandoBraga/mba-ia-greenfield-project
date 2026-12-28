---
kind: phase
name: phase-03-upload-processing
test_specs_aware: true
sources_mtime:
  docs/phases/phase-03-upload-processing/context.md: "2026-12-23T18:56:53.8522656Z"
  docs/phases/phase-03-upload-processing/library-refs.md: "2026-12-23T18:56:53.8453353Z"
  docs/decisions/technical-decisions-upload-processing.md: "2026-12-23T18:56:53.8123231Z"
  docs/decisions/technical-decisions-next-frontend-config-base.md: "2026-12-18T14:24:37.2811074Z"
  docs/decisions/technical-decisions-openapi-docs-nestjs.md: "2026-12-18T14:24:37.2831298Z"
  docs/decisions/technical-decisions-next-frontend-openapi-typing.md: "2026-12-18T14:24:37.2821990Z"
  docs/decisions/technical-decisions-next-frontend-msw-foundation.md: "2026-12-18T14:24:37.2811074Z"
---

# Phase 03 — Upload e Processamento de Vídeos

## Objective

Entregar upload de até 10 GB, criação de rascunho, processamento assíncrono, URL única, reprodução progressiva e download do original.

---

## Step Implementations

### SI-03.1 — Provisionar armazenamento privado

**Description:** Provisionar armazenamento privado.

**Technical actions:**

- Configurar S3 e o serviço compatível no Compose com endpoints adequados aos containers e ao navegador, CORS, exposição de ETag e limpeza de multipart. Implementar operações do adapter com AWS SDK v3. *(per upload-processing/TD-01, upload-processing/TD-02)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Storage adapter | Integration: multipart, ETag, Range, aborto | nestjs-project/src/storage/storage.integration-spec.ts |

**Dependencies:** none

**Acceptance criteria:**

- O serviço local e S3 atendem à prova de contrato de objetos privados. URL emitida para o navegador funciona na origem de verificação.

### SI-03.2 — Persistir vídeos e sessões

**Description:** Persistir vídeos e sessões.

**Technical actions:**

- Criar entidades e migrações conforme Data Model, com UUID, vínculo ao canal, unicidade de sessão ativa e de idempotência. Manter estados de publicação e processamento independentes. *(per upload-processing/TD-03, upload-processing/TD-06)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Video e VideoUploadSession | Integration: constraints, defaults e migrations | nestjs-project/src/videos/video-persistence.integration-spec.ts |

**Dependencies:** none

**Acceptance criteria:**

- Uma sessão expirada libera nova tentativa para o mesmo rascunho. O banco impede duplicação de identidade e sessão ativa.

### SI-03.3 — Provar enfileiramento transacional

**Description:** Provar enfileiramento transacional.

**Technical actions:**

- Validar pg-boss no Node da imagem e PostgreSQL 17. Implementar produtor e integração com a mesma transação TypeORM, usando o contrato video.process. Demonstrar rollback e política de tentativas. *(per upload-processing/TD-04)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Processing queue | Integration: commit, rollback e deduplicação | nestjs-project/src/videos/video-queue.integration-spec.ts |

**Dependencies:** SI-03.2

**Acceptance criteria:**

- Um rollback da transição deixa zero jobs consumíveis. Um commit confirmado disponibiliza o job correspondente.

### SI-03.4 — Gerenciar início, retomada e cancelamento

**Description:** Gerenciar início, retomada e cancelamento.

**Technical actions:**

- Implementar serviço de início idempotente, sessão renovável no mesmo rascunho, listagem de partes, emissão de URLs em lotes e expiração. Validar vínculo entre usuário, canal, vídeo e sessão. *(per upload-processing/TD-02, upload-processing/TD-03)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Upload session service | Unit: estados e autorização | nestjs-project/src/videos/video-upload-session.spec.ts |
| Upload session service | Integration: concorrência, expiração e cancelamento | nestjs-project/src/videos/video-upload-session.integration-spec.ts |

**Dependencies:** SI-03.1, SI-03.2

**Acceptance criteria:**

- Repetir início com a mesma chave devolve a mesma identidade. Cancelar ou expirar sessão libera partes incompletas e mantém o rascunho recuperável.

### SI-03.5 — Concluir upload e reconciliar falhas

**Description:** Concluir upload e reconciliar falhas.

**Technical actions:**

- Validar parte, ETag e tamanho efetivo antes de aceitar o upload. Conciliar falha após confirmar o objeto no storage. Publicar queued e o job em transação única, com proteção contra conclusão concorrente. *(per upload-processing/TD-02, upload-processing/TD-03, upload-processing/TD-04)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Completion service | Unit: validação e reexecução | nestjs-project/src/videos/video-upload-completion.spec.ts |
| Completion service | Integration: falha entre storage e banco | nestjs-project/src/videos/video-upload-completion.integration-spec.ts |

**Dependencies:** SI-03.3, SI-03.4

**Acceptance criteria:**

- Concluir repetidamente produz uma única aceitação lógica e um processamento. Objeto acima do limite não fica disponível ao worker.

### SI-03.6 — Processar mídia no worker

**Description:** Processar mídia no worker.

**Technical actions:**

- Executar worker separado com scratch disk e concorrência dimensionados para 10 GB. Sondar com ffprobe, gerar thumbnail e preparar MP4 H.264/AAC por remux ou transcodificação. Armazenar derivados e gravar metadados antes de ready. *(per upload-processing/TD-04, upload-processing/TD-05, upload-processing/TD-07)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Media worker | Integration: entrada válida, inválida, retry e limpeza | nestjs-project/src/videos/video-worker.integration-spec.ts |

**Dependencies:** SI-03.1, SI-03.3, SI-03.5

**Acceptance criteria:**

- Um original aceito produz duração, metadados, thumbnail e MP4 com seek. Erro terminal resulta em failed e libera temporários.

### SI-03.7 — Autorizar consulta e entrega de mídia

**Description:** Autorizar consulta e entrega de mídia.

**Technical actions:**

- Implementar consulta pelo UUID e verificação do proprietário. Emitir URLs curtas para playback/thumbnail quando ready e download do original aceito com disposição de anexo. *(per upload-processing/TD-06, upload-processing/TD-07, upload-processing/TD-08)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Media access service | Unit: estado e autorização | nestjs-project/src/videos/video-media.spec.ts |
| Media access service | Integration: URL, Range e anexo | nestjs-project/src/videos/video-media.integration-spec.ts |

**Dependencies:** SI-03.2, SI-03.5, SI-03.6

**Acceptance criteria:**

- Proprietário consegue ler trecho do MP4 com 206 e baixar o original. Outro usuário não recebe URL nem metadados do rascunho.

### SI-03.8 — Expor API de controle de upload

**Route:** POST /videos/uploads

**Test Specs:** see `nestjs-project/specs/videos-uploads.plan.md`

**Authorization:** Canal proprietário, com início vinculado ao canal autenticado.

**Description:** Expor API de controle de upload.

**Technical actions:**

- Ligar no controller todos os contratos de início, retomada, consulta de sessão, assinatura, conclusão e cancelamento. Documentar DTOs, códigos e envelope em OpenAPI. *(per upload-processing/TD-02, upload-processing/TD-03, openapi-docs-nestjs/TD-01)*

**Tests:**

_Cobertura E2E definida em Test Specs._

**Dependencies:** SI-03.4, SI-03.5

**Acceptance criteria:**

- Início retorna 201. Conclusão aceita retorna 202, inclusive em repetição. Cancelamento retorna 204. Requisição sem sessão retorna 401 e sessão inacessível retorna 404.

### SI-03.9 — Expor API de consulta e mídia

**Route:** GET /videos/:videoId

**Test Specs:** see `nestjs-project/specs/videos-media.plan.md`

**Authorization:** Canal proprietário, com início vinculado ao canal autenticado.

**Description:** Expor API de consulta e mídia.

**Technical actions:**

- Ligar no controller consulta pelo UUID, emissão de URL de reprodução e download. Documentar sucesso e erros em OpenAPI. *(per upload-processing/TD-06, upload-processing/TD-07, upload-processing/TD-08, openapi-docs-nestjs/TD-01)*

**Tests:**

_Cobertura E2E definida em Test Specs._

**Dependencies:** SI-03.7

**Acceptance criteria:**

- GET de mídia disponível retorna 200 com URL temporária. Playback antes de ready retorna 409 e acesso de outro canal retorna 404.

### SI-03.10 — Integrar contratos tipados ao BFF

**Description:** Integrar contratos tipados ao BFF.

**Technical actions:**

- Exportar e sincronizar OpenAPI e tipos. Implementar Route Handlers same-origin para o controle, usando sessão e cliente tipado existentes. Modelar fixtures MSW no domínio de vídeos. *(per next-frontend-config-base/TD-03, next-frontend-openapi-typing/TD-01, next-frontend-openapi-typing/TD-04, next-frontend-msw-foundation/TD-01)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Route Handlers de upload | Integration: sessão, sucesso e erros upstream via MSW | next-frontend/app/api/videos/uploads/__tests__/route.integration.test.ts |
| Route Handlers de mídia | Integration: autorização e respostas tipadas via MSW | next-frontend/app/api/videos/[videoId]/__tests__/media.integration.test.ts |

**Dependencies:** SI-03.8, SI-03.9

**Acceptance criteria:**

- O BFF encaminha controle e preserva respostas autorizadas. A geração de tipos e o check de atualização OpenAPI passam.

### SI-03.11 — Demonstrar o fluxo e medir o impacto (cross-layer)

**Description:** Demonstrar o fluxo e medir o impacto (cross-layer).

**Test Specs:** see `next-frontend/specs/video-upload-flow.plan.md`, `nestjs-project/specs/video-upload-flow.plan.md`

**Technical actions:**

- Criar página autenticada de verificação disponível em desenvolvimento/testes. Fazer envio multipart direto, retomada, consulta de estado, reprodução MP4 e download do original pelo proprietário. Executar o cenário com storage e worker reais, separado da suíte frontend que usa MSW. Medir AMB-1 por cinco minutos no baseline e cinco minutos durante um envio de 10 GB a 10 req/s nas rotas autenticadas. *(per upload-processing/TD-02, upload-processing/TD-03, upload-processing/TD-07, upload-processing/TD-08)*

**Tests:**

| Artifact | Layer | Test file |
|---|---|---|
| Componente de verificação | Unit: progresso, interrupção e estados | next-frontend/components/videos/__tests__/upload-verification.test.tsx |
| Aceite de desempenho | Integração com stack real: registrar p95 e 5xx | nestjs-project/test/videos/upload-performance.integration-spec.ts |

**Dependencies:** SI-03.6, SI-03.10

**Acceptance criteria:**

- Na página de verificação, o proprietário envia, retoma, reproduz com seek e baixa o original. Durante o envio de 10 GB, o p95 aumenta até 20% sobre o baseline e ocorre zero resposta 5xx.

---

## Technical Specifications

### Data Model

#### Video

| Field | Type | Constraints |
|---|---|---|
| id | UUID | PK gerada na criação do rascunho. Identidade estável da URL. |
| channel_id | FK | Obrigatória. Canal proprietário existente. |
| publication_status | enum | Inicialmente draft. Publicação e visibilidade pertencem à fase 4. |
| processing_status | enum | awaiting_upload, queued, processing, ready ou failed. |
| original_object_key | text | Chave privada única atribuída à transferência aceita. |
| playback_object_key, thumbnail_object_key | text | Chaves privadas. Disponíveis ao concluir o processamento. |
| duration_ms, metadata | bigint, jsonb | Metadados sondados pelo worker. Gravados antes de ready. |

#### VideoUploadSession

| Field | Type | Constraints |
|---|---|---|
| id, video_id | UUID | PK e FK. Uma sessão ativa por vídeo. |
| storage_upload_id, object_key | text | Identificam o multipart. Chave exclusiva por tentativa. |
| declared_size_bytes | bigint | Positivo e limitado a 10.000.000.000 bytes. |
| status, expires_at | enum, timestamptz | Sessão iniciada, em conclusão, concluída, cancelada ou expirada. |
| idempotency_key | text | Unicidade no escopo do canal para o início da operação. |

Aplicar migrações TypeORM com constraints e configuração por domínio. A sessão expira separadamente do rascunho. A tentativa, e não o nome do arquivo, identifica os bytes recebidos. *(per upload-processing/TD-01, upload-processing/TD-02, upload-processing/TD-03, upload-processing/TD-05, upload-processing/TD-06)*

### API Contracts

Os endpoints abaixo são contratos planejados para o NestJS. Publicar shapes e respostas em OpenAPI e gerar os tipos usados pelo BFF e pelo MSW. O navegador usa Route Handlers same-origin para controle, envia partes diretamente ao storage e consome URLs temporárias de mídia. A URL do NestJS fica no BFF. *(per next-frontend-config-base/TD-03, openapi-docs-nestjs/TD-01, next-frontend-openapi-typing/TD-01, next-frontend-openapi-typing/TD-04)*

| Endpoint | Entrada | Resultado |
|---|---|---|
| POST /videos/uploads | Nome, tamanho em bytes e chave de idempotência | 201 com identificador do vídeo e da sessão, validade e tamanho de parte. Replay retorna a mesma identidade. |
| POST /videos/:videoId/uploads | Novo envio para rascunho cuja sessão encerrou | 201 com nova sessão no mesmo vídeo. |
| GET /videos/:videoId/uploads/:sessionId | Identificadores | 200 com estado e partes registradas no storage. |
| POST /videos/:videoId/uploads/:sessionId/parts | Lote limitado de números de parte | 200 com URLs temporárias de envio para as partes autorizadas. |
| POST /videos/:videoId/uploads/:sessionId/complete | Identificadores e lista ordenada de partes e ETags | 202 após aceitar o objeto e enfileirar. Repetição devolve a mesma aceitação. |
| DELETE /videos/:videoId/uploads/:sessionId | Identificadores | 204 após cancelar sessão incompleta. |
| GET /videos/:videoId | Identificador estável | 200 com estado de transferência e processamento. |
| GET /videos/:videoId/playback | Identificador estável | 200 com URL temporária de MP4 e thumbnail após ready. |
| GET /videos/:videoId/download | Identificador estável | 200 com URL temporária de download do original aceito como anexo. |

#### Validation Rules

- Validar tamanho declarado, números de parte, contagem de partes e bytes efetivos no storage antes da aceitação. Expor ETag por CORS na origem autorizada e renovar URLs expiradas dentro da sessão. Abortar partes incompletas ao expirar ou cancelar. *(per upload-processing/TD-01, upload-processing/TD-02, upload-processing/TD-03)*
- O MP4 H.264/AAC tem índice inicial e suporta HTTP Range com resposta 206 para intervalos válidos. Reaproveitar streams compatíveis por remux. Transcodificar formatos aceitos quando necessário. A URL estável identifica o vídeo, enquanto URLs de mídia têm validade curta. *(per upload-processing/TD-05, upload-processing/TD-06, upload-processing/TD-07, upload-processing/TD-08)*
- Comparar cinco minutos de baseline com cinco minutos durante o upload de 10 GB, no mesmo ambiente, a 10 req/s nas operações autenticadas de controle. Aceitar aumento de até 20% no p95 e zero respostas 5xx. Demonstrar envio, reprodução e download do próprio vídeo em página autenticada disponível em ambiente local ou de testes. A página pública pertence à fase 5. *(per upload-processing/TD-02, upload-processing/TD-07, upload-processing/TD-08, AMB-1, AMB-2)*

### Authorization Matrix

| Operação | Anônimo | Autenticado de outro canal | Proprietário |
|---|---|---|---|
| Iniciar upload | 401 | Pode iniciar para o próprio canal | Permitido para seu canal |
| Retomar, assinar partes, concluir ou cancelar | 401 | 404 | Permitido no estado aplicável |
| Consultar rascunho ou emitir URL de reprodução ou download | 401 | 404 | Permitido no estado aplicável |

Derivar o canal da sessão autenticada. Validar o vínculo vídeo–canal e sessão–vídeo antes de acessar o storage. Preservar sessão por cookie no BFF e acesso privado ao bucket. A página de verificação segue a mesma autorização. *(per phase-02-auth-frontend/TD-01, upload-processing/TD-01, upload-processing/TD-03, upload-processing/TD-08)*

### Error Catalog

Usar o envelope herdado `{ statusCode, error, message }` nas respostas de controle. *(per phase-02-auth/TD-07)*

| error | HTTP | Trigger |
|---|---|---|
| VALIDATION_ERROR | 400 | Entrada inválida ou descrição de partes inconsistente. |
| UNAUTHORIZED | 401 | Sessão inexistente ou inválida. |
| VIDEO_NOT_FOUND | 404 | Vídeo ou sessão inacessível ao usuário. |
| UPLOAD_STATE_CONFLICT | 409 | Operação incompatível com a sessão ou conclusão concorrente ainda em curso. |
| VIDEO_NOT_READY | 409 | Mídia pedida antes de estar disponível. |
| UPLOAD_SESSION_EXPIRED | 410 | Sessão expirada para o proprietário. |
| UPLOAD_SIZE_LIMIT_EXCEEDED | 413 | Tamanho declarado ou efetivo acima de 10 GB. |

Respostas diretas do storage pertencem ao protocolo de transferência. Tratar expiração e falha transitória no cliente e renovar URLs através do BFF. *(per upload-processing/TD-02, upload-processing/TD-03)*

### Events/Messages

#### video.process

| Aspecto | Contrato |
|---|---|
| Produtor | API após confirmar tamanho e identidade do original no storage. |
| Transporte | pg-boss no PostgreSQL. A transição para queued e o envio ocorrem na mesma transação TypeORM. |
| Payload | Identificadores de vídeo e sessão concluída. O worker resolve a chave privada pelo banco. |
| Consumidor | Worker separado com FFmpeg e ffprobe, disco temporário limitado e concorrência dimensionada para o arquivo máximo. |
| Entrega | Retry limitado para falhas transitórias. Processamento repetível por vídeo e sessão, com proteção contra conclusão concorrente e publicação duplicada de resultados. |
| Resultado | Gravar duração, metadados, thumbnail e MP4 antes de ready. Registrar failed em erro terminal. |
| Recuperação | Conciliar objeto confirmado com transação interrompida. Demonstrar rollback conjunto de transição e job. |

Manter o worker fora do processo HTTP e validar compatibilidade de pg-boss com o Node da imagem, PostgreSQL e transação TypeORM. A fila de produção depende dessa prova. *(per upload-processing/TD-04, upload-processing/TD-05, upload-processing/TD-07)*

---

## Dependency Map

```
SI-03.1 (root) — Provisionar armazenamento privado
SI-03.2 (root) — Persistir vídeos e sessões
SI-03.3 ← SI-03.2 — Provar enfileiramento transacional
SI-03.4 ← SI-03.1, SI-03.2 — Gerenciar início, retomada e cancelamento
SI-03.5 ← SI-03.3, SI-03.4 — Concluir upload e reconciliar falhas
SI-03.6 ← SI-03.1, SI-03.3, SI-03.5 — Processar mídia no worker
SI-03.7 ← SI-03.2, SI-03.5, SI-03.6 — Autorizar consulta e entrega de mídia
SI-03.8 ← SI-03.4, SI-03.5 — Expor API de controle de upload
SI-03.9 ← SI-03.7 — Expor API de consulta e mídia
SI-03.10 ← SI-03.8, SI-03.9 — Integrar contratos tipados ao BFF
SI-03.11 ← SI-03.6, SI-03.10 — Demonstrar o fluxo e medir o impacto (cross-layer)
```

---

## Deliverables

- [x] SI-03.1 — Provisionar armazenamento privado
- [ ] SI-03.2 — Persistir vídeos e sessões
- [ ] SI-03.3 — Provar enfileiramento transacional
- [ ] SI-03.4 — Gerenciar início, retomada e cancelamento
- [ ] SI-03.5 — Concluir upload e reconciliar falhas
- [ ] SI-03.6 — Processar mídia no worker
- [ ] SI-03.7 — Autorizar consulta e entrega de mídia
- [ ] SI-03.8 — Expor API de controle de upload
- [ ] SI-03.9 — Expor API de consulta e mídia
- [ ] SI-03.10 — Integrar contratos tipados ao BFF
- [ ] SI-03.11 — Demonstrar o fluxo e medir o impacto (cross-layer)

**Full test suites:**

- [ ] NestJS unitários e integração em `nestjs-project/` com `docker compose exec nestjs-api npm test` e `docker compose exec nestjs-api npm run test:integration`.
- [ ] NestJS E2E em `nestjs-project/` com `docker compose exec nestjs-api npm run test:e2e`.
- [ ] Next.js unitários e integração em `next-frontend/` com `docker compose exec next-frontend npm test`.
- [ ] Next.js E2E no host, a partir de `next-frontend/`, com `npx playwright test` e o frontend containerizado em modo MSW.
- [ ] TypeScript e lint em ambos os serviços com `docker compose exec <serviço> npx tsc --noEmit` e `docker compose exec <serviço> npm run lint` a partir da stack correspondente.
- [ ] Build de produção em ambos os serviços com `docker compose exec <serviço> npm run build`.
- [ ] Aceite de mídia com serviços reais. Registrar evidências de envio de 10 GB, status ready, seek HTTP 206, download do original e resultado de desempenho conforme AMB-1.
