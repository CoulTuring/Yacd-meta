import React, { useCallback, useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { useTranslation } from 'react-i18next';
import { fetchRuleProviders, RuleProvider } from '~/api/rule-provider';
import { fetchRuleProviderContent, updateRuleProviderContent } from '~/api/custom-rules';
import { ClashAPIConfig } from '~/types';
import s from './CustomRules.module.scss';

type Props = {
  apiConfig: ClashAPIConfig;
};

function CustomRules({ apiConfig }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const { data: allProviders } = useQuery(
    ['/providers/rules/file-only', apiConfig],
    async () => {
      const res = await fetchRuleProviders('/providers/rules', apiConfig);
      return Object.values(res.byName).filter(
        (p: RuleProvider) => p.vehicleType === 'File'
      );
    },
    {
      suspense: false,
      useErrorBoundary: false,
      retry: 1,
      staleTime: 30000,
    }
  );

  const providers = allProviders || [];

  const [activeTab, setActiveTab] = useState<string>('');
  const [text, setText] = useState('');
  const [savedText, setSavedText] = useState('');
  const [toast, setToast] = useState<{ msg: string; type: string } | null>(null);

  useEffect(() => {
    if (providers.length > 0 && !activeTab) {
      setActiveTab(providers[0].name);
    }
  }, [providers, activeTab]);

  const {
    data: content,
    isLoading,
    isError,
  } = useQuery(
    ['/providers/rules/content', activeTab, apiConfig],
    () => fetchRuleProviderContent(activeTab, apiConfig),
    {
      enabled: !!activeTab,
      suspense: false,
      useErrorBoundary: false,
      retry: 1,
      onError: () => {},
    }
  );

  useEffect(() => {
    if (content) {
      const t = content.join('\n');
      setText(t);
      setSavedText(t);
    }
  }, [content]);

  const saveMutation = useMutation(
    (domains: string[]) => updateRuleProviderContent(activeTab, domains, apiConfig),
    {
      onSuccess: () => {
        setSavedText(text);
        queryClient.invalidateQueries(['/providers/rules/content', activeTab]);
        setToast({ msg: t('custom_rules_saved'), type: 'success' });
        setTimeout(() => setToast(null), 3000);
      },
      onError: (err: Error) => {
        setToast({ msg: err.message, type: 'error' });
        setTimeout(() => setToast(null), 5000);
      },
    }
  );

  const handleSave = useCallback(() => {
    const domains = text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    saveMutation.mutate(domains);
  }, [text, saveMutation]);

  const handleTabChange = useCallback(
    (name: string) => {
      if (text !== savedText) {
        if (!window.confirm(t('custom_rules_discard'))) return;
      }
      setActiveTab(name);
    },
    [text, savedText, t]
  );

  const hasChanges = text !== savedText;

  if (!providers.length) {
    return (
      <div className={s.container}>
        <div className={s.header}>{t('Custom Rules')}</div>
        <div className={s.loading}>{t('custom_rules_no_providers')}</div>
      </div>
    );
  }

  return (
    <div className={s.container}>
      <div className={s.header}>{t('Custom Rules')}</div>

      <div className={s.tabs}>
        {providers.map((p: RuleProvider) => (
          <button
            key={p.name}
            className={`${s.tab} ${p.name === activeTab ? s.tabActive : ''}`}
            onClick={() => handleTabChange(p.name)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className={s.help}>
        <p>{t('custom_rules_help_title')}</p>
        <ul>
          <li>
            <code>example.com</code> — {t('custom_rules_help_exact')}
          </li>
          <li>
            <code>+.example.com</code> — {t('custom_rules_help_subdomain')}
          </li>
        </ul>
      </div>

      {isLoading ? (
        <div className={s.loading}>Loading...</div>
      ) : isError ? (
        <div className={s.loading}>{t('custom_rules_load_error')}</div>
      ) : (
        <textarea
          className={s.editor}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
        />
      )}

      <button
        className={`${s.saveBtn} ${hasChanges ? s.saveBtnActive : ''}`}
        onClick={handleSave}
        disabled={!hasChanges || saveMutation.isLoading}
      >
        {saveMutation.isLoading ? t('custom_rules_saving') : t('custom_rules_save')}
      </button>

      {toast && <div className={`${s.toast} ${s[toast.type]}`}>{toast.msg}</div>}
    </div>
  );
}

export default CustomRules;
