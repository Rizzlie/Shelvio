import { Body, Controller, Get, HttpCode, Param, Post, Res, UseGuards } from '@nestjs/common';
import { type Actor, CurrentActor, SessionGuard } from '@shelvio/api/auth';
import { Lookup } from '@shelvio/api/lookup/domain';
import {
  type Candidate,
  CandidateParams,
  type CandidateSearch,
  SearchCandidates,
} from '@shelvio/shared/contracts';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import type * as z from 'zod';

/**
 * TypeScript can't extend a class whose instances are a union (code | query), so this DTO is
 * declared over `object`. The pipe still validates with `SearchCandidates` and hands over its
 * output.
 */
class SearchCandidatesDto extends createZodDto(SearchCandidates as z.ZodType<object>) {}
class CandidateParamsDto extends createZodDto(CandidateParams) {}

/** Lookups in the metadata sources: anyone signed in may search, no collection is involved. */
@Controller('lookups')
@UseGuards(SessionGuard)
export class LookupsController {
  constructor(private readonly lookup: Lookup) {}

  /**
   * Summary candidates and each asked source's status; 400 `lookup.invalidIsbn` for a book code
   * that isn't an ISBN, 429 `lookup.tooManySearches` for a person who searches too often. Changes
   * nothing, so 200.
   */
  @Post('search')
  @HttpCode(200)
  search(
    @CurrentActor() actor: Actor,
    @Body() body: SearchCandidatesDto,
  ): Promise<CandidateSearch> {
    return this.lookup.searchCandidates(actor, body as SearchCandidates);
  }

  /** The full candidate behind a reference; 404 `common.notFound` for an unknown one. */
  @Get('candidates/:ref')
  candidate(@Param() { ref }: CandidateParamsDto): Promise<Candidate> {
    return this.lookup.getCandidate(ref);
  }

  /**
   * Where the candidate's cover is at its source (`CandidateCover`), `null` when it has none; 404
   * `common.notFound` for an unknown candidate. Written as JSON here, since Nest answers a returned
   * `null` with an empty body.
   */
  @Get('candidates/:ref/cover')
  async cover(@Param() { ref }: CandidateParamsDto, @Res() response: Response): Promise<void> {
    response.json(await this.lookup.findCover(ref));
  }
}
