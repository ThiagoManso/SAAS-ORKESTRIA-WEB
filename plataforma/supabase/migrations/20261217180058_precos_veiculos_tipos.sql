alter type public.tipo_veiculo add value if not exists 'van' after 'utilitario';
alter type public.tipo_veiculo add value if not exists 'vuc' after 'van';
alter type public.tipo_veiculo add value if not exists 'tres_quartos' after 'vuc';
alter type public.tipo_veiculo add value if not exists 'toco' after 'tres_quartos';
alter type public.tipo_veiculo add value if not exists 'truck' after 'toco';
alter type public.tipo_veiculo add value if not exists 'carreta' after 'truck';;
