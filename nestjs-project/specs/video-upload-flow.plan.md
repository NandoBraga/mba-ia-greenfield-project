---
subproject: backend
runner: jest+supertest
scope: phase-03-upload-processing
si: SI-03.11
target_file: test/video-upload-flow.e2e-spec.ts
---

# Fluxo de mídia com serviços reais — Test Plan

## Application Overview

O teste confirma a passagem do arquivo original pelo storage, pela fila e pelo worker. O roteiro de desempenho usa a mesma topologia sem MSW.

## Test Scenarios

### 1. Fluxo de mídia com serviços reais

**Setup:** Isolar banco, fila e bucket. Usar aplicação NestJS, storage e worker reais com FFmpeg. Para desempenho, executar o teste de integração dedicado descrito no SI com uma fixture válida de 10 GB.

#### 1.1. processar-e-entregar-original-e-mp4

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Iniciar um rascunho por HTTP, enviar um original válido em partes ao storage, confirmar conclusão e aguardar o worker.
    - expect: O mesmo UUID passa a ready, com duração, metadados e thumbnail disponíveis.
  2. Como proprietário, obter a URL de playback e requisitar um intervalo válido usando Range.
    - expect: 206 com Content-Range compatível com o intervalo e conteúdo MP4.
  3. Obter e seguir a URL de download.
    - expect: O storage entrega um anexo que coincide byte a byte com o original.

#### 1.2. verificar-desempenho-do-upload-de-10-gb

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Executar o aceite dedicado com os mesmos endpoints autenticados, ambiente e distribuição da carga nas duas janelas. Coletar cinco minutos de baseline a 10 req/s e outros cinco minutos a 10 req/s durante o envio direto de um único vídeo válido de 10.000.000.000 bytes.
    - expect: As duas janelas completas ficam registradas com as taxas observadas, o p95 e o total de respostas 5xx. A transferência permanece ativa durante a janela de medição.
  2. Comparar as janelas e confirmar a conclusão do upload.
    - expect: O p95 sob carga é no máximo 120% do baseline, há zero respostas 5xx na janela de upload e o arquivo de 10 GB é aceito. O cenário pesado é executado separadamente da suíte E2E padrão, reutilizando as medições do teste de integração dedicado.
