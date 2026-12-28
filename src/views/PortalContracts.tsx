'use client';

import { useT } from '@/i18n/I18nProvider';
import { useRef, useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import ModernSpinner from '@/components/ModernSpinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { usePortalContractsQuery } from '@/lib/server-state/hooks';
import { queryKeys } from '@/lib/server-state/query-keys';
import {
  formatContractAmount,
  getPortalContract,
  signPortalContract,
  type PortalContract,
} from '@/lib/api/portal-api';
import { toast } from 'sonner';
import { ScrollText, Pen, Check, AlertTriangle, Upload } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { signatureFromFile, todayIsoDate } from '@/lib/signature-image';
import { useProcessingWhile } from '@/lib/processing/store';

const PortalContracts = () => {
  const t = useT();
  const queryClient = useQueryClient();
  const { data: contracts, isPending } = usePortalContractsQuery();
  const contractRows = contracts ?? [];
  const isInitialLoading = isPending && !contracts;

  const [selectedContract, setSelectedContract] = useState<PortalContract | null>(null);
  const [signatureError, setSignatureError] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  useProcessingWhile('signing', isSigning);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  // A signature is drawn on the pad or uploaded as a picture.
  const [mode, setMode] = useState<'draw' | 'upload'>('draw');
  const [uploaded, setUploaded] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState('');
  const [signDate, setSignDate] = useState(todayIsoDate);
  const [detailsError, setDetailsError] = useState(false);

  // The list leaves the contract body out, so load it when the contract is opened.
  const contractDetail = useQuery({
    queryKey: ['portal-contract', selectedContract?.id],
    queryFn: () => getPortalContract(selectedContract!.id),
    enabled: !!selectedContract,
  });

  useEffect(() => {
    if (selectedContract && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = 'hsl(220, 25%, 10%)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
      }
    }
  }, [selectedContract]);

  const resetSignature = () => {
    setHasSignature(false);
    setSignatureError(false);
    setDetailsError(false);
    setMode('draw');
    setUploaded(null);
    setSignDate(todayIsoDate());
  };

  const closeContractDialog = () => {
    setSelectedContract(null);
    resetSignature();
  };

  const pickSignatureFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      toast.error(t('contracts.signatureWrongType'));
      return;
    }
    try {
      setUploaded(await signatureFromFile(file));
      setSignatureError(false);
    } catch {
      toast.error(t('contracts.signatureUnreadable'));
    }
  };

  const openContractDialog = (contractId: string) => {
    const contractToSign = contractRows.find((contract) => contract.id === contractId);
    if (!contractToSign) return;
    setSelectedContract(contractToSign);
    resetSignature();
  };

  const startDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setIsDrawing(true);
    const rect = canvas.getBoundingClientRect();
    // The pad is drawn at 560×150 but shown at the screen's width, so scale to its pixels.
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const x = ('touches' in e ? e.touches[0].clientX : e.clientX) - rect.left;
    const y = ('touches' in e ? e.touches[0].clientY : e.clientY) - rect.top;
    ctx.beginPath();
    ctx.moveTo(x * sx, y * sy);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    // The pad is drawn at 560×150 but shown at the screen's width, so scale to its pixels.
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const x = ('touches' in e ? e.touches[0].clientX : e.clientX) - rect.left;
    const y = ('touches' in e ? e.touches[0].clientY : e.clientY) - rect.top;
    ctx.lineTo(x * sx, y * sy);
    ctx.stroke();
    setHasSignature(true);
    setSignatureError(false);
  };

  const stopDraw = () => setIsDrawing(false);

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handleSign = async () => {
    const signed = mode === 'upload' ? !!uploaded : hasSignature;
    if (!signed) {
      setSignatureError(true);
      return;
    }
    if (!fullName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(signDate)) {
      setDetailsError(true);
      return;
    }

    if (selectedContract) {
      setIsSigning(true);

      try {
        const signatureData =
          mode === 'upload' ? uploaded : canvasRef.current?.toDataURL('image/png');
        if (!signatureData) {
          setSignatureError(true);
          return;
        }

        await signPortalContract(selectedContract.id, {
          signatureData,
          fullName: fullName.trim(),
          date: signDate,
        });

        queryClient.setQueryData<PortalContract[]>(queryKeys.contracts, (prev = []) =>
          prev.map((contract) =>
            contract.id === selectedContract.id ? { ...contract, status: 'signed' as const } : contract
          )
        );
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }).catch(() => undefined);
        toast.success(t('contracts.signed', { name: selectedContract.name }));
        closeContractDialog();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t('contracts.signFailed'));
      } finally {
        setIsSigning(false);
      }
    }
  };

  return (
    <div className='space-y-6'>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className='text-2xl font-bold'>{t('contracts.title')}</h1>
        <p className='text-muted-foreground'>{t('contracts.subtitle')}</p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.4 }}
      >
        <Card>
          <CardContent className='p-0'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('contracts.name')}</TableHead>
                  <TableHead>{t('contracts.dateSent')}</TableHead>
                  <TableHead className='text-end'>{t('contracts.amount')}</TableHead>
                  <TableHead>{t('contracts.status')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isInitialLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className='py-10'>
                      <div className='flex items-center justify-center gap-2 text-muted-foreground'>
                        <ModernSpinner size='sm' color='primary' />
                        <span className='text-sm'>{t('contracts.loading')}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : contractRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className='py-10 text-center text-muted-foreground'>
                      {t('contracts.empty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  contractRows.map((contract, i) => (
                    <motion.tr
                      key={contract.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.15 + i * 0.04, duration: 0.3 }}
                      className='border-b border-border transition-colors hover:bg-muted/50'
                    >
                      <TableCell>
                        <div className='flex items-center gap-2'>
                          <ScrollText className='h-4 w-4 text-primary' />
                          <span className='font-medium'>{contract.name}</span>
                        </div>
                      </TableCell>
                      <TableCell>{contract.dateSent}</TableCell>
                      <TableCell className='text-end font-semibold'>
                        {formatContractAmount(contract.amount, contract.currency)}
                      </TableCell>
                      <TableCell>
                        <div className='flex items-center gap-2'>
                          {contract.status === 'signed' ? (
                            <Badge
                              variant='outline'
                              className='border-emerald-500/20 bg-emerald-500/10 text-emerald-600'
                            >
                              <Check className='me-1 h-3 w-3' /> {t('contracts.statusSigned')}
                            </Badge>
                          ) : contract.status === 'expired' ? (
                            <Badge
                              variant='outline'
                              className='border-destructive/30 bg-destructive/10 text-destructive'
                            >
                              {t('contracts.statusExpired')}
                            </Badge>
                          ) : contract.status === 'cancelled' ? (
                            <Badge
                              variant='outline'
                              className='border-muted-foreground/30 bg-muted text-muted-foreground'
                            >
                              {t('contracts.statusCancelled')}
                            </Badge>
                          ) : (
                            <div className='flex items-center gap-2'>
                              <Badge
                                variant='outline'
                                className='border-amber-500/20 bg-amber-500/10 text-amber-600'
                              >
                                {t('contracts.awaiting')}
                              </Badge>
                              <Button
                                size='sm'
                                variant='outline'
                                className='gap-1.5 border-primary/30 text-primary hover:bg-primary/10'
                                onClick={() => openContractDialog(contract.id)}
                              >
                                <Pen size={12} /> {t('contracts.signNow')}
                              </Button>
                            </div>
                          )}
                        </div>
                      </TableCell>
                    </motion.tr>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </motion.div>

      <Dialog open={!!selectedContract} onOpenChange={(open) => !open && closeContractDialog()}>
        <DialogContent className='max-h-[90vh] max-w-2xl overflow-y-auto'>
          <DialogHeader>
            <DialogTitle className='flex items-center gap-2'>
              <ScrollText className='h-5 w-5 text-primary' />
              {selectedContract?.name}
            </DialogTitle>
            <DialogDescription>
              {t('contracts.reviewBody')}
            </DialogDescription>
          </DialogHeader>

          {selectedContract && (
            <div className='space-y-6'>
              {contractDetail.isPending ? (
                <div className='flex h-40 items-center justify-center'>
                  <ModernSpinner />
                </div>
              ) : contractDetail.isError ? (
                <p className='rounded-lg border border-border bg-muted/30 p-6 text-sm text-muted-foreground'>
                  {t('contracts.loadFailed')}
                </p>
              ) : (
                // The contract is a styled document written for a white page. A sandboxed iframe
                // keeps it readable in dark mode, keeps its styles out of the portal, and blocks scripts.
                <iframe
                  title={selectedContract.name}
                  sandbox=''
                  srcDoc={contractDocument(contractDetail.data.content)}
                  className='h-[50vh] w-full rounded-lg border border-border bg-white'
                />
              )}

              <div className='flex items-center justify-between rounded-lg bg-muted/50 px-4 py-3 text-sm'>
                <span className='text-muted-foreground'>{t('contracts.value')}</span>
                <span className='text-lg font-bold'>
                  {formatContractAmount(selectedContract.amount, selectedContract.currency)}
                </span>
              </div>

              <div className='space-y-2'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <label className='text-sm font-medium'>{t('contracts.yourSignature')}</label>
                  <div className='flex gap-2'>
                    <Button
                      type='button'
                      size='sm'
                      variant={mode === 'draw' ? 'default' : 'outline'}
                      className='gap-1.5'
                      onClick={() => setMode('draw')}
                    >
                      <Pen size={14} /> {t('contracts.drawSignature')}
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant={mode === 'upload' ? 'default' : 'outline'}
                      className='gap-1.5'
                      onClick={() => setMode('upload')}
                    >
                      <Upload size={14} /> {t('contracts.uploadSignature')}
                    </Button>
                  </div>
                </div>
                <input
                  ref={fileRef}
                  type='file'
                  accept='image/png,image/jpeg,image/webp'
                  className='hidden'
                  onChange={(e) => {
                    void pickSignatureFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                {mode === 'upload' && (
                  <button
                    type='button'
                    onClick={() => fileRef.current?.click()}
                    className={`flex h-[150px] w-full items-center justify-center rounded-lg border-2 border-dashed bg-white p-2 ${
                      signatureError ? 'border-destructive' : 'border-border'
                    }`}
                  >
                    {uploaded ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={uploaded}
                        alt={t('contracts.signaturePreview')}
                        className='max-h-full max-w-full'
                      />
                    ) : (
                      <span className='flex flex-col items-center gap-1 text-sm text-gray-500'>
                        <Upload size={18} /> {t('contracts.chooseSignatureImage')}
                      </span>
                    )}
                  </button>
                )}
                <div
                  className={`rounded-lg border-2 border-dashed p-1 ${
                    signatureError ? 'border-destructive' : 'border-border'
                  } bg-white ${mode === 'draw' ? '' : 'hidden'}`}
                >
                  <canvas
                    ref={canvasRef}
                    aria-label={t('contracts.signaturePad')}
                    width={560}
                    height={150}
                    className='w-full touch-none rounded cursor-crosshair'
                    onMouseDown={startDraw}
                    onMouseMove={draw}
                    onMouseUp={stopDraw}
                    onMouseLeave={stopDraw}
                    onTouchStart={startDraw}
                    onTouchMove={draw}
                    onTouchEnd={stopDraw}
                  />
                </div>
                {mode === 'draw' && (
                  <div className='flex justify-end'>
                    <Button
                      variant='ghost'
                      size='sm'
                      onClick={clearSignature}
                      className='text-xs text-muted-foreground'
                    >
                      {t('contracts.clear')}
                    </Button>
                  </div>
                )}
                <AnimatePresence>
                  {signatureError && (
                    <motion.p
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5 }}
                      className='flex items-center gap-1.5 text-xs text-destructive'
                    >
                      <AlertTriangle size={12} /> {t('contracts.signatureRequired')}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>

              <div className='grid gap-3 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <label htmlFor='sign-full-name' className='text-sm font-medium'>
                    {t('contracts.fullName')}
                  </label>
                  <Input
                    id='sign-full-name'
                    value={fullName}
                    maxLength={120}
                    autoComplete='name'
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setDetailsError(false);
                    }}
                    aria-invalid={detailsError && !fullName.trim()}
                  />
                </div>
                <div className='space-y-1.5'>
                  <label htmlFor='sign-date' className='text-sm font-medium'>
                    {t('contracts.signDate')}
                  </label>
                  <Input
                    id='sign-date'
                    type='date'
                    value={signDate}
                    onChange={(e) => {
                      setSignDate(e.target.value);
                      setDetailsError(false);
                    }}
                  />
                </div>
              </div>
              {detailsError && (
                <p className='flex items-center gap-1.5 text-xs text-destructive'>
                  <AlertTriangle size={12} /> {t('contracts.detailsRequired')}
                </p>
              )}

              <motion.div whileTap={{ scale: 0.97 }}>
                <Button
                  onClick={handleSign}
                  className='gradient-bg w-full gap-2 text-primary-foreground'
                  size='lg'
                  disabled={isSigning}
                >
                  <Pen size={16} /> {t('contracts.signSave')}
                </Button>
              </motion.div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PortalContracts;

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Wraps the contract in a white page; plain-text contracts keep their line breaks. */
function contractDocument(content: string): string {
  const body = /<[a-z][\s\S]*>/i.test(content)
    ? content
    : `<pre style="white-space:pre-wrap;font:inherit">${escapeHtml(content)}</pre>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff;color:#111827;color-scheme:light;font:14px/1.6 system-ui,sans-serif}body{padding:20px}</style></head><body>${body}</body></html>`;
}
