---
subproject: backend
runner: jest+supertest
scope: phase-03-upload-processing
si: SI-03.9
target_file: test/videos-media.e2e-spec.ts
---

# API de consulta e mídia — Test Plan

## Application Overview

A API consulta o rascunho por UUID e emite URLs temporárias de mídia para o proprietário.

## Test Scenarios

### 1. API de consulta e mídia

**Setup:** Bootstrap NestJS com guards, pipes e filtros reais, Supertest e banco de teste isolado. Preparar um vídeo pronto, outro com processamento pendente e objetos de mídia privados acessíveis pelo storage local.

#### 1.1. consultar-e-receber-acesso-temporario

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Consultar GET /videos/:videoId como proprietário de um vídeo pronto.
    - expect: 200 com o UUID e estado ready.
  2. Consultar GET /videos/:videoId/playback e GET /videos/:videoId/download.
    - expect: Ambos retornam 200 com URLs temporárias. A primeira entrega acesso ao MP4 e thumbnail e a segunda ao original como anexo.

#### 1.2. recusar-reproducao-antes-de-ready

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Consultar GET /videos/:videoId/playback como proprietário de vídeo em processamento.
    - expect: 409 com VIDEO_NOT_READY, sem URL de mídia.

#### 1.3. ocultar-rascunho-de-outro-canal

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Usar credenciais de outro canal para consultar o UUID conhecido em GET /videos/:videoId, /playback e /download.
    - expect: 404 em todas as consultas, sem URLs ou metadados do rascunho.
