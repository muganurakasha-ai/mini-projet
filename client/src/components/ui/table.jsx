import { cn } from '../../lib/utils'
export const Table = ({ className, ...props }) => <div className="w-full overflow-x-auto"><table className={cn('w-full caption-bottom text-sm', className)} {...props} /></div>
export const TableHeader = ({ className, ...props }) => <thead className={cn('[&_tr]:border-b [&_tr]:border-zinc-100', className)} {...props} />
export const TableBody = ({ className, ...props }) => <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />
export const TableRow = ({ className, ...props }) => <tr className={cn('border-b border-zinc-100 transition-colors hover:bg-zinc-50/70', className)} {...props} />
export const TableHead = ({ className, ...props }) => <th className={cn('h-11 px-4 text-left align-middle text-[10px] font-semibold uppercase tracking-[.12em] text-zinc-400', className)} {...props} />
export const TableCell = ({ className, ...props }) => <td className={cn('px-4 py-3.5 align-middle text-xs text-zinc-700', className)} {...props} />
