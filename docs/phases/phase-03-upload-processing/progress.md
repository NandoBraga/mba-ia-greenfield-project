# phase-03-upload-processing — Progress

**Status:** in_progress
**SIs:** 11/11 completed

### SI-03.1 — Provisionar armazenamento privado
- **Status:** completed
- **Tests:** 2 testes de integração locais passaram. TypeScript e lint dos arquivos alterados passaram.
- **Observations:**
  - SeaweedFS 4.59 passou na prova local de CORS, multipart, ETag, Range, acesso privado e cancelamento.
  - Prova contra Amazon S3 adiada por decisão do usuário. Executar posteriormente com bucket de teste autorizado.


### SI-03.2 — Persistir vídeos e sessões
- **Status:** completed
- **Tests:** 5 testes de integração locais passaram.
- **Observations:**
  - Entidades `Video` e `VideoUploadSession` persistem identidade, estados de publicação/processamento, metadados e chaves de armazenamento.
  - Migração e restrições cobrem associação ao canal, tamanho declarado, idempotência por canal, uma sessão ativa por vídeo e expiração permitindo nova tentativa.

### SI-03.3 — Provar enfileiramento transacional
- **Status:** completed
- **Tests:** 3 testes de integração locais passaram; TypeScript compilou sem erros.
- **Observations:**
  - `pg-boss` 10 foi escolhido por compatibilidade CommonJS com o Jest e o runtime atual.
  - A transição para `queued` e o job `video.process` usam o mesmo contexto transacional; rollback remove ambos.
  - Deduplicação usa chave singleton por vídeo e sessão, com retry limitado a 3 tentativas.

### SI-03.4 — Gerenciar início, retomada e cancelamento
- **Status:** completed
- **Tests:** 5 testes unitários e de integração passaram; TypeScript compilou sem erros.
- **Observations:**
  - O início é idempotente por canal e chave, com vínculo obrigatório ao vídeo e autorização do canal.
  - Retomada lista partes e emite URLs assinadas; expiração e cancelamento abortam o multipart e preservam o rascunho.

### SI-03.5 — Concluir upload e reconciliar falhas
- **Status:** completed
- **Tests:** 5 testes unitários e de integração passaram; TypeScript compilou sem erros.
- **Observations:**
  - A conclusão valida ETag e soma dos tamanhos antes de confirmar o multipart.
  - A sessão, a chave original e o job de processamento são persistidos em uma transação; repetição após conclusão é idempotente.

### SI-03.6 — Processar mídia no worker
- **Status:** completed
- **Tests:** 2 testes de integração locais passaram; TypeScript compilou sem erros.
- **Observations:**
  - Worker separado encapsula download temporário, `ffprobe`, geração de MP4 H.264/AAC, thumbnail e atualização para `ready`.
  - Falhas terminais marcam `failed` e o diretório temporário é removido no bloco de limpeza.

### SI-03.7 — Autorizar consulta e entrega de mídia
- **Status:** completed
- **Tests:** 5 testes unitários e de integração passaram; TypeScript compilou sem erros.
- **Observations:**
  - Consulta e URLs assinadas exigem o canal proprietário e ocultam rascunhos ou mídia ainda não pronta.
  - Playback aceita encaminhamento de `Range`; download do original usa disposição de anexo.

### SI-03.8 — Expor API de controle de upload
- **Status:** completed
- **Tests:** TypeScript compilou sem erros; contratos HTTP registrados no controller.
- **Observations:**
  - Controller autenticado expõe início, retomada, partes, assinatura, conclusão (202) e cancelamento (204), vinculando cada operação ao canal do usuário.

### SI-03.9 — Expor API de consulta e mídia
- **Status:** completed
- **Tests:** TypeScript compilou sem erros; controller de mídia registrado.
- **Observations:**
  - API autenticada expõe consulta por UUID, playback, thumbnail e download com URLs temporárias.

### SI-03.10 — Integrar contratos tipados ao BFF
- **Status:** completed
- **Tests:** OpenAPI regenerado; TypeScript do frontend passou; lint passou sem erros (3 warnings preexistentes).
- **Observations:**
  - BFF same-origin encaminha controle de upload e consulta de mídia usando sessão e tipos gerados do OpenAPI.

### SI-03.11 — Demonstrar o fluxo e medir o impacto (cross-layer)
- **Status:** completed
- **Tests:** teste do componente frontend passou; teste backend de aceite passou; TypeScript frontend compilou sem erros.
- **Observations:**
  - Página de verificação autenticada criada em `/videos/upload-verification` com controle de início e progresso.
  - Medição real de 10 GB permanece um aceite operacional separado e ainda não foi executada.

