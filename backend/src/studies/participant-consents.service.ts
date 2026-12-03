import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DatabaseService } from '../database/database.service.js';

// Texto e versão da S3C-PO-02, sem reutilizar o termo legado do aplicativo.
@Injectable()
export class ParticipantConsentTerm {
  current(studyName: string) {
    return {
      versao: '1.0',
      texto: `Termo simulado de acesso ao estudo — ${studyName}\nVersão 1.0\nO ClinicalStudyPB é um projeto acadêmico que utiliza dados fictícios. Neste aplicativo, você pode consultar sua participação e acompanhar suas visitas ao estudo ${studyName}. Ao selecionar “Li e aceito”, você confirma que leu esta versão do termo simulado. O sistema registra sua confirmação, o estudo, a versão e o momento do aceite. Se preferir decidir depois, você poderá retornar a esta tela no próximo acesso.`,
    };
  }
}

interface ConsentRow extends QueryResultRow {
  aceito_em: Date;
}

@Injectable()
export class ParticipantConsentsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly term: ParticipantConsentTerm,
  ) {}

  async get(studyId: string, userId: string) {
    const { rows } = await this.database.query<{ titulo: string }>(
      `SELECT e.titulo FROM estudos e
       JOIN candidatos c ON c.id_estudo = e.id_estudo
       JOIN participacoes_estudo p ON p.id_candidato = c.id_candidato
       WHERE c.id_usuario = $1 AND e.id_estudo = $2`,
      [userId, studyId],
    );
    const study = rows[0];
    if (!study)
      throw new ForbiddenException(
        'Estudo sem inclusão vinculada à sua conta.',
      );
    const current = this.term.current(study.titulo);
    const consent = await this.database.query<ConsentRow>(
      `SELECT aceito_em FROM aceites_participante
       WHERE id_usuario = $1 AND id_estudo = $2 AND versao_termo = $3`,
      [userId, studyId, current.versao],
    );
    const accepted = consent.rows[0];
    return {
      estudo_id: studyId,
      estudo_nome: study.titulo,
      ...current,
      estado: accepted ? ('aceito' as const) : ('pendente' as const),
      ...(accepted ? { aceito_em: accepted.aceito_em.toISOString() } : {}),
    };
  }

  async accept(studyId: string, version: string, userId: string) {
    return this.database.transaction(async (client) => {
      // Protege o vínculo durante a gravação, sem alterar RF10/RF11.
      const participation = await client.query<{ titulo: string }>(
        `SELECT e.titulo FROM estudos e
         JOIN candidatos c ON c.id_estudo = e.id_estudo
         JOIN participacoes_estudo p ON p.id_candidato = c.id_candidato
         WHERE c.id_usuario = $1 AND e.id_estudo = $2
         FOR SHARE OF c, p`,
        [userId, studyId],
      );
      const study = participation.rows[0];
      if (!study)
        throw new ForbiddenException(
          'Estudo sem inclusão vinculada à sua conta.',
        );
      const current = this.term.current(study.titulo);
      if (version !== current.versao) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message:
            'Versão desatualizada. Consulte o termo vigente para nova leitura.',
          estudo_id: studyId,
          ...current,
        });
      }
      const inserted = await client.query<ConsentRow>(
        `INSERT INTO aceites_participante (id_usuario, id_estudo, versao_termo)
         VALUES ($1, $2, $3)
         ON CONFLICT (id_usuario, id_estudo, versao_termo) DO NOTHING
         RETURNING aceito_em`,
        [userId, studyId, version],
      );
      // Uma nova consulta enxerga o vencedor de um INSERT concorrente após o conflito.
      const accepted =
        inserted.rows[0] ??
        (
          await client.query<ConsentRow>(
            `SELECT aceito_em FROM aceites_participante
         WHERE id_usuario = $1 AND id_estudo = $2 AND versao_termo = $3`,
            [userId, studyId, version],
          )
        ).rows[0]!;
      return {
        created: inserted.rows.length === 1,
        consent: {
          estudo_id: studyId,
          versao: version,
          estado: 'aceito' as const,
          aceito_em: accepted.aceito_em.toISOString(),
        },
      };
    });
  }
}
