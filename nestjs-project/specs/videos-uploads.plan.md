---
subproject: backend
runner: jest+supertest
scope: phase-03-upload-processing
si: SI-03.8
target_file: test/videos-uploads.e2e-spec.ts
---

# API de controle de upload — Test Plan

## Application Overview

A API cria o rascunho e controla a transferência multipart direta para um storage privado.

## Test Scenarios

### 1. API de controle de upload

**Setup:** Bootstrap do módulo NestJS com os mesmos guards, pipes e filtros da aplicação, Supertest, banco de teste limpo e storage S3 compatível isolado. Criar dois canais com credenciais distintas.

#### 1.1. iniciar-e-consultar-sessao

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Como proprietário autenticado, enviar POST /videos/uploads com nome, tamanho válido e chave de idempotência.
    - expect: 201 com IDs de vídeo e sessão, validade e tamanho da parte. O vídeo está em rascunho e pertence ao canal autenticado.
  2. Repetir o início com a mesma chave e consultar GET /videos/:videoId/uploads/:sessionId.
    - expect: A operação preserva ambos os IDs. A consulta retorna 200 com o estado e as partes registradas.

#### 1.2. assinar-partes-e-concluir-duas-vezes

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Solicitar URLs com POST /videos/:videoId/uploads/:sessionId/parts e enviar as partes ao storage.
    - expect: 200 com URLs temporárias para as partes solicitadas. O storage devolve ETags.
  2. Chamar POST /videos/:videoId/uploads/:sessionId/complete com a lista ordenada dos ETags, depois repetir depois da aceitação.
    - expect: Ambas as conclusões retornam 202 para os mesmos IDs. Há uma única aceitação lógica e um job de processamento.

#### 1.3. cancelar-e-reiniciar-no-mesmo-video

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Enviar uma parte e chamar DELETE /videos/:videoId/uploads/:sessionId.
    - expect: 204. A sessão é cancelada e o rascunho permanece.
  2. Chamar POST /videos/:videoId/uploads para iniciar nova sessão.
    - expect: 201 com novo ID de sessão e o mesmo ID de vídeo.

#### 1.4. recusar-acesso-e-entrada-invalida

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Chamar POST /videos/uploads sem sessão e, separadamente, consultar sessão válida usando o outro canal.
    - expect: 401 sem sessão e 404 para o outro canal. Nenhuma resposta contém URL ou dados do upload.
  2. Como proprietário, iniciar declarando 10.000.000.001 bytes e solicitar assinatura com número de parte inválido em uma sessão válida.
    - expect: 413 com UPLOAD_SIZE_LIMIT_EXCEEDED no primeiro caso e 400 com VALIDATION_ERROR no segundo. A API não emite URLs para essas entradas.
