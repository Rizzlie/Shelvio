import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { SessionGuard } from '@shelvio/api/auth';
import { Catalog } from '@shelvio/api/catalog/domain';
import { type Creator, CreatorsQuery } from '@shelvio/shared/contracts';
import { createZodDto } from 'nestjs-zod';

class CreatorsQueryDto extends createZodDto(CreatorsQuery) {}

/** Creators, shared by every collection: anyone signed in may search them. */
@Controller('creators')
@UseGuards(SessionGuard)
export class CreatorsController {
  constructor(private readonly catalog: Catalog) {}

  /** The creator autocomplete: at most 10, those starting with the query first. */
  @Get()
  search(@Query() { query }: CreatorsQueryDto): Promise<Creator[]> {
    return this.catalog.searchCreators(query);
  }
}
