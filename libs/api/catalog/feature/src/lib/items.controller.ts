import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { type Actor, CurrentActor, SessionGuard } from '@shelvio/api/auth';
import { Catalog } from '@shelvio/api/catalog/domain';
import {
  CollectionItemsQuery,
  type CollectionItemsPage,
  CollectionParams,
  CreateItem,
  type Item,
  ItemParams,
} from '@shelvio/shared/contracts';
import { createZodDto } from 'nestjs-zod';
import type * as z from 'zod';

class CollectionParamsDto extends createZodDto(CollectionParams) {}
class CollectionItemsQueryDto extends createZodDto(CollectionItemsQuery) {}
/**
 * TypeScript can't extend a class whose instances are a union (book | vinyl), so this DTO is
 * declared over `object`. The pipe still validates with `CreateItem` and hands over its output.
 */
class CreateItemDto extends createZodDto(CreateItem as z.ZodType<object>) {}
class ItemParamsDto extends createZodDto(ItemParams) {}

/**
 * Items inside one collection. Thin: each route is one operation, which checks access itself, so
 * someone else's or a deleted collection is 404 `common.notFound` like an unknown one.
 */
@Controller('collections/:id/items')
@UseGuards(SessionGuard)
export class CollectionItemsController {
  constructor(private readonly catalog: Catalog) {}

  /** The temporary collection list: newest first, 50 per page. */
  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
    @Query() query: CollectionItemsQueryDto,
  ): Promise<CollectionItemsPage> {
    return this.catalog.listCollectionItems(actor, id, query);
  }

  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Param() { id }: CollectionParamsDto,
    @Body() body: CreateItemDto,
  ): Promise<Item> {
    return this.catalog.createItem(actor, id, body as CreateItem);
  }
}

/** One item, wherever it is. An item the actor can't see is 404 `common.notFound`. */
@Controller('items')
@UseGuards(SessionGuard)
export class ItemsController {
  constructor(private readonly catalog: Catalog) {}

  @Get(':id')
  get(@CurrentActor() actor: Actor, @Param() { id }: ItemParamsDto): Promise<Item> {
    return this.catalog.getItem(actor, id);
  }
}
