---
subproject: frontend
runner: playwright
scope: phase-03-upload-processing
si: SI-03.11
target_file: tests/video-upload-flow.e2e-spec.ts
---

# Verificação autenticada de vídeo — Test Plan

## Application Overview

A página de verificação em desenvolvimento ou testes demonstra envio, retomada, reprodução e download pelo proprietário.

## Test Scenarios

### 1. Verificação autenticada de vídeo

**Setup:** Usar next-frontend/tests/fixtures.ts e o Next.js em Docker. O BFF real chama handlers MSW no servidor para o controle. Usar mídia pequena e storage de teste alcançável pelo navegador para o tráfego direto. Manter a medição de 10 GB em execução separada com a stack real.

#### 1.1. retomar-envio-e-reproduzir-video

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Entrar como proprietário e selecionar um MP4 válido na página de verificação.
    - expect: A página mostra o rascunho e o progresso do envio.
  2. Interromper uma parte e retomar o envio na mesma sessão.
    - expect: O ID do vídeo permanece. As partes confirmadas não são reenviadas e o processamento passa a pronto.
  3. Iniciar a reprodução e saltar para outro instante.
    - expect: O player inicia e muda a posição sem exigir download completo. A transferência parcial pode ser observada pela resposta 206 do storage.
  4. Selecionar download na mesma página.
    - expect: O navegador inicia o download do original e o arquivo baixado corresponde ao conteúdo selecionado.

#### 1.2. bloquear-pagina-sem-sessao

**Covers AC:** #1
**Source:** auto
**Last sync:** 2026-12-23T19:02:39.5715689Z

**Steps:**
  1. Abrir a página de verificação sem sessão.
    - expect: A página exige autenticação e não oferece controles de upload nem URLs de mídia.
