import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader } from '@/src/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/src/components/ui/table';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Badge } from '@/src/components/ui/badge';
import {
  Archive,
  RotateCcw,
  Trash2,
  Search,
  Package,
  FolderTree,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useAuth } from '../../../context/AuthContext';
import { notify } from '../../../lib/notify';
import { archiveService, ArchivedItem } from '../../../services/archive.service';

const TABS = [
  { id: 'products', label: 'Products', icon: Package },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'media', label: 'Media Assets', icon: ImageIcon },
] as const;

export function ArchiveList() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentTab = (searchParams.get('entityType') || 'products').toLowerCase();
  const currentPage = parseInt(searchParams.get('page') || '1', 10);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');

  // Selection for action dialogs
  const [itemToRestore, setItemToRestore] = useState<ArchivedItem | null>(null);
  const [itemToPurge, setItemToPurge] = useState<ArchivedItem | null>(null);

  const canWrite = hasPermission('Settings', 'write');

  // Query archived items
  const { data, isLoading } = useQuery({
    queryKey: ['archive', currentTab, currentPage, searchQuery],
    queryFn: () =>
      archiveService.getArchived({
        entityType: currentTab,
        page: currentPage,
        limit: 15,
        search: searchQuery || undefined,
      }),
  });

  const items = data?.data || [];
  const meta = data?.meta || { total: 0, page: 1, limit: 15, totalPages: 1, counts: { products: 0, categories: 0, media: 0 } };

  // Restore Mutation
  const restoreMutation = useMutation({
    mutationFn: ({ entityType, id }: { entityType: string; id: string }) =>
      archiveService.restore(entityType, id),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['archive'] });
      queryClient.invalidateQueries({ queryKey: [vars.entityType] });
      notify.success('Restored Successfully', `"${itemToRestore?.name || 'Item'}" was restored as Draft.`);
      setItemToRestore(null);
    },
    onError: (err: any) => {
      notify.apiError(err, 'Failed to restore archived item.');
    },
  });

  // Purge Mutation
  const purgeMutation = useMutation({
    mutationFn: ({ entityType, id }: { entityType: string; id: string }) =>
      archiveService.purge(entityType, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['archive'] });
      notify.success('Purged Permanently', `"${itemToPurge?.name || 'Item'}" was permanently deleted.`);
      setItemToPurge(null);
    },
    onError: (err: any) => {
      notify.apiError(err, 'Failed to purge item permanently.');
    },
  });

  const handleTabChange = (tabId: string) => {
    setSearchParams({ entityType: tabId, page: '1' });
    setSearchQuery('');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams({ entityType: currentTab, page: '1', search: searchQuery });
  };

  const handlePageChange = (newPage: number) => {
    setSearchParams({
      entityType: currentTab,
      page: String(newPage),
      ...(searchQuery ? { search: searchQuery } : {}),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <Archive className="h-8 w-8 text-primary" />
          <h1 className="text-3xl font-bold tracking-tight">Archive</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          View, restore, or permanently purge soft-deleted products, categories, and media assets.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b space-x-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = currentTab === tab.id;
          const count = meta.counts?.[tab.id as keyof typeof meta.counts] ?? 0;

          return (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
                isActive
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              <Badge variant={isActive ? 'default' : 'secondary'} className="ml-1 text-xs px-2 py-0.5">
                {count}
              </Badge>
            </button>
          );
        })}
      </div>

      {/* Table Card */}
      <Card>
        <CardHeader className="py-4">
          <div className="flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
            <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-80">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder={`Search archived ${currentTab}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8"
              />
            </form>
            <div className="text-xs text-muted-foreground">
              Total {meta.total} archived {currentTab}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{currentTab === 'media' ? 'Asset' : 'Item'}</TableHead>
                <TableHead>Identifier</TableHead>
                {currentTab === 'products' && <TableHead>Category / Price</TableHead>}
                {currentTab === 'categories' && <TableHead>Products</TableHead>}
                {currentTab === 'media' && <TableHead>Format / Size</TableHead>}
                <TableHead>Archived Date</TableHead>
                <TableHead className="w-[180px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                    Loading archived items...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                    No archived {currentTab} found.
                  </TableCell>
                </TableRow>
              ) : (
                items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded border overflow-hidden bg-muted flex-shrink-0 flex items-center justify-center">
                          {item.thumbnail ? (
                            <img src={item.thumbnail} alt={item.name} className="h-full w-full object-cover" />
                          ) : (
                            <span className="text-[10px] text-muted-foreground">No img</span>
                          )}
                        </div>
                        <span className="truncate max-w-[200px] sm:max-w-[280px]" title={item.name}>
                          {item.name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs font-mono">
                      {item.identifier || 'N/A'}
                    </TableCell>
                    {currentTab === 'products' && (
                      <TableCell>
                        <div className="text-xs">
                          <div>{item.metadata?.categoryName || 'Uncategorized'}</div>
                          <div className="text-muted-foreground">
                            ৳{Number(item.metadata?.price || 0).toFixed(2)}
                          </div>
                        </div>
                      </TableCell>
                    )}
                    {currentTab === 'categories' && (
                      <TableCell className="text-xs">
                        {item.metadata?.productsCount ?? 0} product(s)
                      </TableCell>
                    )}
                    {currentTab === 'media' && (
                      <TableCell className="text-xs text-muted-foreground">
                        {item.metadata?.mimeType || 'unknown'} •{' '}
                        {item.metadata?.size ? `${(item.metadata.size / 1024).toFixed(0)} KB` : 'N/A'}
                      </TableCell>
                    )}
                    <TableCell className="text-xs text-muted-foreground">
                      {item.archivedAt ? new Date(item.archivedAt).toLocaleDateString() : 'N/A'}
                    </TableCell>
                    <TableCell className="text-right">
                      {canWrite ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setItemToRestore(item)}
                            className="h-8 gap-1 text-xs"
                            title="Restore back to catalog"
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-primary" />
                            Restore
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setItemToPurge(item)}
                            className="h-8 gap-1 text-xs text-destructive hover:bg-destructive/10"
                            title="Permanently Purge"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Purge
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Read-only</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div>
            Page {meta.page} of {meta.totalPages}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() => handlePageChange(meta.page - 1)}
              className="h-8 w-8 p-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={meta.page >= meta.totalPages}
              onClick={() => handlePageChange(meta.page + 1)}
              className="h-8 w-8 p-0"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Restore Confirm Dialog */}
      <ConfirmDialog
        isOpen={!!itemToRestore}
        onOpenChange={(open) => !open && setItemToRestore(null)}
        title={`Restore ${itemToRestore?.name || 'Item'}`}
        description={
          <>
            Are you sure you want to restore <strong>{itemToRestore?.name}</strong>? It will be re-activated with status <strong>Draft</strong> and become available in the catalog.
          </>
        }
        confirmText="Restore Item"
        variant="default"
        isLoading={restoreMutation.isPending}
        onConfirm={() => {
          if (itemToRestore) {
            restoreMutation.mutate({ entityType: currentTab, id: itemToRestore.id });
          }
        }}
      />

      {/* Purge Confirm Dialog */}
      <ConfirmDialog
        isOpen={!!itemToPurge}
        onOpenChange={(open) => !open && setItemToPurge(null)}
        title={`Permanently Purge ${itemToPurge?.name || 'Item'}`}
        description={
          <div className="space-y-2">
            <div>
              Are you sure you want to permanently delete <strong>{itemToPurge?.name}</strong>?
            </div>
            <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-md text-destructive flex items-start gap-2 text-xs">
              <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Warning:</strong> This action is IRREVERSIBLE. All database records, inventories, and cloud storage images will be permanently destroyed.
              </span>
            </div>
          </div>
        }
        confirmText="Permanently Purge"
        variant="destructive"
        isLoading={purgeMutation.isPending}
        onConfirm={() => {
          if (itemToPurge) {
            purgeMutation.mutate({ entityType: currentTab, id: itemToPurge.id });
          }
        }}
      />
    </div>
  );
}

export default ArchiveList;
