import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Collections } from '@shelvio/api/collections/domain';
import { type Actor, CurrentActor, SessionGuard } from '@shelvio/api/auth';
import {
  type Collection,
  type CollectionList,
  CollectionParams,
  CreateCollection,
  RenameCollection,
} from '@shelvio/shared/contracts';
import { createZodDto } from 'nestjs-zod';

class CollectionParamsDto extends createZodDto(CollectionParams) {}
class CreateCollectionDto extends createZodDto(CreateCollection) {}
class RenameCollectionDto extends createZodDto(RenameCollection) {}

/**
 * The actor's collections. Thin: each route is one operation, which checks access itself, so
 * someone else's or a deleted collection is 404 `common.notFound` like an unknown one.
 */
@Controller('collections')
@UseGuards(SessionGuard)
export class CollectionsController {
  constructor(private readonly collections: Collections) {}

  @Get()
  list(@CurrentActor() actor: Actor): Promise<CollectionList> {
    return this.collections.listCollections(actor);
  }

  @Post()
  create(@CurrentActor() actor: Actor, @Body() body: CreateCollectionDto): Promise<Collection> {
    return this.collections.createCollection(actor, body);
  }

  @Get(':id')
  get(@CurrentActor() actor: Actor, @Param() { id }: CollectionParamsDto): Promise<Collection> {
    return this.collections.getCollection(actor, id);
  }

  @Patch(':id')
  rename(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
    @Body() body: RenameCollectionDto,
  ): Promise<Collection> {
    return this.collections.renameCollection(actor, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@CurrentActor() actor: Actor, @Param() { id }: CollectionParamsDto): Promise<void> {
    return this.collections.deleteCollection(actor, id);
  }
}
