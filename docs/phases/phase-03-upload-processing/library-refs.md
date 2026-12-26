---
libs:
  "@aws-sdk/client-s3":
    version: "SDK v3"
    context7_id: null
    fetched_at: "2026-12-23T18:56:02.1571608Z"
  "@aws-sdk/s3-request-presigner":
    version: "SDK v3"
    context7_id: null
    fetched_at: "2026-12-23T18:56:02.1607953Z"
  "pg-boss":
    version: "A fixar após prova transacional"
    context7_id: null
    fetched_at: "2026-12-23T18:56:02.1608095Z"
  "FFmpeg":
    version: "A fixar na imagem do worker"
    context7_id: null
    fetched_at: "2026-12-23T18:56:02.1608176Z"
sources_mtime:
  docs/decisions/technical-decisions-upload-processing.md: "2026-12-23T18:56:53.8123231Z"
---

# Library References — Upload e Processamento de Vídeos

Context7 indisponível. Foram consultadas as fontes oficiais.

### @aws-sdk/client-s3

Validar criação, listagem, conclusão e abort do multipart no storage local. [AWS SDK v3](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/migrate-s3.html)

### @aws-sdk/s3-request-presigner

Pré-assinar upload por parte e leitura temporária. Verificar o endpoint alcançável pelo navegador. [AWS SDK v3](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/migrate-s3.html)

### pg-boss

Provar enfileiramento e rollback na mesma transação TypeORM com Node 25.6.0 e PostgreSQL 17. [pg-boss](https://github.com/timgit/pg-boss)

### FFmpeg

Usar ffprobe para sondagem e FFmpeg para extrair frames e preparar MP4 com faststart. [ffprobe](https://ffmpeg.org/ffprobe.html) · [FFmpeg Formats](https://ffmpeg.org/ffmpeg-formats.html)
