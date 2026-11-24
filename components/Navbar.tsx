import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Menu, Globe, X, ExternalLink, Briefcase, Sun, Moon } from 'lucide-react';
import { NAV_LINKS, TOOL_CATEGORIES } from '../constants';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { ToolCategory, NavProps } from '../types';
import LanguageModal from './LanguageModal';

const OTHER_PROJECTS = [
  {
    name: 'iFirmware Hub',
    url: 'https://ifirmwarehub.blogspot.com/',
    desc: 'Official Firmware, ROMs & Mobile Tech Hub',
    badge: 'Firmware'
  },
  {
    name: 'Invoice Pro App',
    url: 'https://invoiceproapp.blogspot.com/',
    desc: 'Online Billing, Invoice & Receipt Generator',
    badge: 'App'
  },
  {
    name: 'Deen Academy',
    url: 'https://deenaccademy.blogspot.com/',
    desc: 'Online Learning, Educational Courses & Resources',
    badge: 'Academy'
  },
  {
    name: 'OneSoft Shop',
    url: 'https://onesoftshop.blogspot.com/',
    desc: 'Software Utilities, Digital Solutions & Downloads',
    badge: 'Store'
  },
];

const CategoryList = ({ category, onToolClick, t }: { category: ToolCategory | undefined, onToolClick: (id: string, e: React.MouseEvent) => void, t: any }) => {
  if (!category) return null;
  
  const getCatTitle = (key: string) => {
    const map: Record<string, string> = {
      'MOST POPULAR': 'cat.popular',
      'MERGE': 'cat.merge',
      'SPLIT': 'cat.split',
      'EDIT & SIGN': 'cat.edit_sign',
      'COMPRESS & SCANS': 'cat.compress',
      'SECURITY': 'cat.security',
      'CONVERT FROM PDF': 'cat.convert_from',
      'CONVERT TO PDF': 'cat.convert_to',
      'OTHERS': 'cat.others',
    };
    return t(map[key] || key);
  };

  return (
    <div className="mb-6 break-inside-avoid">
      <h3 className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider border-b border-gray-100 dark:border-slate-800 pb-2 mb-3">
        {getCatTitle(category.title)}
      </h3>
      <ul className="space-y-2">
        {category.items.map((item) => (
          <li key={item.id}>
            <a 
              href="#" 
              onClick={(e) => onToolClick(item.id, e)}
              className="flex items-center text-gray-800 dark:text-gray-200 hover:text-brand-600 dark:hover:text-brand-400 group/item transition-colors"
            >
              <item.icon className={`w-4 h-4 mr-2 ${item.color || 'text-gray-400'} flex-shrink-0 transition-colors group-hover/item:text-brand-600`} />
              <span className="text-sm font-medium transition-colors">
                {t(`tool.${item.id}.title`, item.title)}
              </span>
              {item.isNew && (
                <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                  {t('badge.new', 'New')}
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
};

const Navbar: React.FC<NavProps> = ({ onNavigate }) => {
  const { themeColor, setThemeColor, isDarkMode, toggleDarkMode } = useTheme();
  const { t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langModalOpen, setLangModalOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [projectsDropdownOpen, setProjectsDropdownOpen] = useState(false);
  const projectsRef = useRef<HTMLDivElement>(null);

  // Close projects dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (projectsRef.current && !projectsRef.current.contains(event.target as Node)) {
        setProjectsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getCategory = (title: string): ToolCategory | undefined => 
    TOOL_CATEGORIES.find(c => c.title === title);

  const handleToolClick = (toolId: string, e: React.MouseEvent) => {
    e.preventDefault();
    if (toolId === 'extract' || toolId === 'extract-2') onNavigate('extract-pages');
    else if (toolId === 'compress' || toolId === 'compress-2') onNavigate('compress-pdf');
    else if (toolId === 'merge' || toolId === 'merge-2') onNavigate('merge-pdf');
    else if (toolId === 'delete-pages' || toolId === 'delete-pages-2') onNavigate('delete-pages');
    else if (toolId === 'crop') onNavigate('crop-pdf');
    else if (toolId === 'pdf-editor' || toolId === 'pdf-editor-2' || toolId === 'fill-sign' || toolId === 'fill-sign-2') onNavigate('pdf-editor');
    else if (toolId === 'pdf-to-word' || toolId === 'pdf-word-2' || toolId === 'pdf-ppt' || toolId === 'pdf-text') onNavigate('pdf-to-word');
    else if (toolId === 'split' || toolId === 'split-pages' || toolId === 'split-bookmarks' || toolId === 'split-half' || toolId === 'split-size' || toolId === 'split-text') onNavigate('split-pdf');
    else if (toolId === 'edit-metadata') onNavigate('edit-metadata');
    else if (toolId === 'organize') onNavigate('organize-pdf');
    else if (toolId === 'alternate') onNavigate('alternate-mix');
    else if (toolId === 'header-footer' || toolId === 'page-numbers') onNavigate('header-footer');
    else if (toolId === 'excel-pdf') onNavigate('excel-to-pdf');
    else if (toolId === 'pdf-jpg') onNavigate('pdf-to-jpg');
    else if (toolId === 'pdf-excel') onNavigate('pdf-to-excel');
    else if (toolId === 'ocr') onNavigate('ocr-pdf');
    else if (toolId === 'create-forms') onNavigate('create-forms');
    else if (toolId === 'unlock') onNavigate('unlock-pdf');
    else if (toolId === 'protect') onNavigate('protect-pdf');
    else if (toolId === 'watermark') onNavigate('watermark-pdf');
    else if (toolId === 'grayscale') onNavigate('grayscale-pdf');
    else if (toolId === 'flatten') onNavigate('flatten-pdf');
    else if (toolId === 'resize') onNavigate('resize-pdf');
    else if (toolId === 'bates') onNavigate('bates-numbering');
    else if (toolId === 'batch-rename') onNavigate('batch-rename');
    else if (toolId === 'generate-qr-code' || toolId === 'qr-code') onNavigate('generate-qr-code');
    else if (toolId === 'flip-pdf' || toolId === 'flip') onNavigate('flip-pdf');
    else if (toolId === 'deskew') onNavigate('deskew-pdf');
    else if (toolId === 'jpg-pdf') onNavigate('jpg-to-pdf');
    else if (toolId === 'html-pdf') onNavigate('html-to-pdf');
    else if (toolId === 'word-pdf' || toolId === 'ppt-pdf') onNavigate('merge-pdf');
    else if (toolId === 'repair') onNavigate('compress-pdf');
    else onNavigate('home');
    setMobileMenuOpen(false);
    setIsDropdownOpen(false);
  };

  return (
    <>
    <nav className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md sticky top-0 z-50 shadow-md rounded-b-2xl border-b border-gray-100 dark:border-slate-800 transition-colors font-sans">
      <div className="max-w-[1400px] mx-auto flex items-center justify-between px-4 md:px-8 h-[70px]">
        <div className="flex items-center gap-8 h-full">
          <div 
            className="group relative flex items-center gap-2.5 cursor-pointer flex-shrink-0 select-none rounded-2xl px-2.5 py-1.5 -mx-2.5 transition-all duration-300 ease-out hover:bg-brand-50/80 dark:hover:bg-brand-950/50 hover:ring-1 hover:ring-brand-200/80 dark:hover:ring-brand-800/60 active:scale-[0.98]"
            onClick={() => onNavigate('home')}
            data-no-translate="true"
          >
            <div className="relative flex-shrink-0">
              {/* Soft ambient brand glow behind icon on hover */}
              <span className="pointer-events-none absolute -inset-1 rounded-2xl bg-brand-400/50 dark:bg-brand-500/35 blur-md opacity-0 scale-75 transition-all duration-500 ease-out group-hover:opacity-100 group-hover:scale-110" />
              {/* Brand icon badge: steady container so only the T letter zooms & swirls */}
              <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 flex items-center justify-center text-white font-bold text-xl shadow-md shadow-brand-200/80 dark:shadow-none ring-1 ring-inset ring-white/25 transition-shadow duration-300 group-hover:shadow-lg group-hover:shadow-brand-400/45 dark:group-hover:shadow-brand-500/35">
                <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
                  <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 bg-white/30 rounded-bl-md" />
                  <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                </span>
                <span className="toolazon-brand-t relative z-10 inline-block origin-center">T</span>
              </div>
            </div>
            <div className="relative flex flex-col">
              <span className="text-2xl font-bold tracking-tight text-black dark:text-white transition-colors duration-300 group-hover:text-brand-500 dark:group-hover:text-brand-400">
                Toolazon
              </span>
              <span className="pointer-events-none h-[2px] w-0 group-hover:w-full rounded-full bg-gradient-to-r from-brand-400 via-brand-500 to-brand-600 transition-all duration-300 ease-out" />
            </div>
          </div>
          
          <div className="hidden md:flex items-center h-full space-x-2 text-sm font-medium text-gray-600 dark:text-gray-300">
            {NAV_LINKS.map((link) => {
              const linkLabel = link.name === 'All Tools' ? t('nav.all_tools') :
                                link.name === 'Compress' ? t('nav.compress') :
                                link.name === 'Edit' ? t('nav.edit') :
                                link.name === 'Fill & Sign' ? t('nav.fill_sign') :
                                link.name === 'Merge' ? t('nav.merge') :
                                link.name === 'Delete Pages' ? t('nav.delete_pages') :
                                link.name === 'Crop' ? t('nav.crop') : link.name;

              if (link.name === 'All Tools') {
                return (
                  <div 
                    key={link.name} 
                    className="relative group h-full flex items-center"
                    onMouseEnter={() => setIsDropdownOpen(true)}
                    onMouseLeave={() => setIsDropdownOpen(false)}
                  >
                    <button 
                      className={`flex items-center px-4 py-2 group-hover:bg-gray-50/80 dark:group-hover:bg-slate-800/80 rounded-lg transition-colors font-bold ${isDropdownOpen ? 'text-brand-600 dark:text-brand-400' : 'text-gray-800 dark:text-gray-200'}`}
                    >
                      {linkLabel}
                      <ChevronDown className={`w-3 h-3 ml-1 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>
                    
                    {isDropdownOpen && (
                      <div className="absolute top-[60px] left-0 pt-2 w-[750px] lg:w-[960px] block z-50">
                        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-slate-800 p-8 grid grid-cols-4 gap-8 max-h-[85vh] overflow-y-auto">
                          <div className="col-span-1"><CategoryList category={getCategory('MOST POPULAR')} onToolClick={handleToolClick} t={t} /></div>
                          <div className="col-span-1">
                            <CategoryList category={getCategory('MERGE')} onToolClick={handleToolClick} t={t} />
                            <CategoryList category={getCategory('SPLIT')} onToolClick={handleToolClick} t={t} />
                          </div>
                          <div className="col-span-1">
                            <CategoryList category={getCategory('EDIT & SIGN')} onToolClick={handleToolClick} t={t} />
                            <CategoryList category={getCategory('COMPRESS & SCANS')} onToolClick={handleToolClick} t={t} />
                            <CategoryList category={getCategory('SECURITY')} onToolClick={handleToolClick} t={t} />
                          </div>
                          <div className="col-span-1">
                            <CategoryList category={getCategory('CONVERT FROM PDF')} onToolClick={handleToolClick} t={t} />
                            <CategoryList category={getCategory('CONVERT TO PDF')} onToolClick={handleToolClick} t={t} />
                            <CategoryList category={getCategory('OTHERS')} onToolClick={handleToolClick} t={t} />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <a 
                  key={link.name} 
                  href={link.href}
                  onClick={(e) => {
                      e.preventDefault();
                      setIsDropdownOpen(false);
                      if (link.name === 'Extract Pages') onNavigate('extract-pages');
                      else if (link.name === 'Compress') onNavigate('compress-pdf');
                      else if (link.name === 'Merge') onNavigate('merge-pdf');
                      else if (link.name === 'Delete Pages') onNavigate('delete-pages');
                      else if (link.name === 'Crop') onNavigate('crop-pdf');
                      else if (link.name === 'Edit') onNavigate('pdf-editor');
                      else onNavigate('home');
                  }}
                  className="px-4 py-2 text-gray-800 dark:text-gray-200 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-gray-50/80 dark:hover:bg-slate-800/80 rounded-lg transition-colors font-medium whitespace-nowrap"
                >
                  {linkLabel}
                </a>
              );
            })}
          </div>
        </div>

        <div className="flex items-center space-x-2 text-sm font-medium">
          {/* My Other Projects Dropdown Menu */}
          <div className="relative" ref={projectsRef}>
            <button
              onClick={() => setProjectsDropdownOpen(!projectsDropdownOpen)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs md:text-sm font-semibold transition-all border ${
                projectsDropdownOpen 
                  ? 'bg-brand-50 dark:bg-slate-800 text-brand-600 dark:text-brand-400 border-brand-200 dark:border-brand-800 shadow-sm' 
                  : 'text-gray-700 dark:text-gray-200 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-gray-50 dark:hover:bg-slate-800 border-transparent'
              }`}
              title={t('nav.other_projects', 'My Other Projects')}
            >
              <Briefcase className="w-4 h-4 text-brand-500" />
              <span className="hidden sm:inline">{t('nav.other_projects', 'My Other Projects')}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${projectsDropdownOpen ? 'rotate-180 text-brand-600 dark:text-brand-400' : 'text-gray-400'}`} />
            </button>

            {projectsDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 sm:w-80 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-gray-100 dark:border-slate-800 p-2 z-50">
                <div className="px-3 py-2 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
                  <p className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider">{t('nav.other_projects', 'My Other Projects')}</p>
                  <span className="text-[10px] font-semibold bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 px-2 py-0.5 rounded-full">4 Sites</span>
                </div>
                <div className="py-1 space-y-1">
                  {OTHER_PROJECTS.map((project) => (
                    <a
                      key={project.url}
                      href={project.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setProjectsDropdownOpen(false)}
                      className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-brand-50 dark:hover:bg-slate-800/80 group transition-all"
                    >
                      <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-slate-800 group-hover:bg-brand-100 dark:group-hover:bg-brand-950 flex items-center justify-center text-gray-600 dark:text-gray-300 group-hover:text-brand-600 dark:group-hover:text-brand-400 flex-shrink-0 transition-colors mt-0.5">
                        <ExternalLink className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-sm font-bold text-gray-800 dark:text-gray-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 truncate">
                            {project.name}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-800 group-hover:bg-brand-100 dark:group-hover:bg-brand-950 text-gray-600 dark:text-gray-300 group-hover:text-brand-700 dark:group-hover:text-brand-300 flex-shrink-0">
                            {project.badge}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5 group-hover:text-gray-600 dark:group-hover:text-gray-300">
                          {project.desc}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button 
            className="md:hidden p-2 text-gray-600 dark:text-gray-300 hover:text-brand-600"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>

          {/* Right controls divider & icons */}
          <div className="flex items-center gap-2 pl-3 border-l border-gray-200 dark:border-slate-700">
            {/* Global Dark Mode Toggle */}
            <button 
              onClick={toggleDarkMode}
              className="text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-amber-400 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle dark mode"
            >
              {isDarkMode ? (
                <Sun className="w-5 h-5 text-amber-400" />
              ) : (
                <Moon className="w-5 h-5 text-gray-600 dark:text-gray-300" />
              )}
            </button>

            {/* Language Selector */}
            <button 
              onClick={() => setLangModalOpen(true)}
              className="text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white p-2 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              title="Change Language"
              aria-label="Change Language"
            >
               <Globe className="w-5 h-5" />
            </button>
            
            {/* Theme Color Picker */}
            <div 
              className="relative w-6 h-6 rounded-full overflow-hidden shadow-sm cursor-pointer hover:scale-110 transition-transform border border-gray-200 dark:border-slate-700 ring-2 ring-white dark:ring-slate-900"
              style={{ backgroundColor: themeColor }}
              title="Choose theme color"
            >
              <input 
                type="color" 
                value={themeColor}
                onChange={(e) => setThemeColor(e.target.value)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                aria-label="Choose theme color"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden absolute top-full left-0 w-full bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-800 shadow-xl py-4 px-4 flex flex-col space-y-2 z-40 max-h-[85vh] overflow-y-auto rounded-b-2xl">

           {/* Dark Mode toggle for mobile */}
           <div className="flex items-center justify-between px-4 py-2.5 bg-gray-50 dark:bg-slate-800/80 rounded-xl mb-1">
             <span className="text-sm font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-2">
               {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-gray-500" />}
               <span>{isDarkMode ? 'Dark Mode (Active)' : 'Light Mode (Active)'}</span>
             </span>
             <button
               onClick={toggleDarkMode}
               className="px-3 py-1 text-xs font-bold rounded-lg bg-brand-500 text-white hover:bg-brand-600 transition-colors"
             >
               Toggle
             </button>
           </div>

           {NAV_LINKS.filter(l => l.name !== 'All Tools').map((link) => {
              const linkLabel = link.name === 'Compress' ? t('nav.compress') :
                                link.name === 'Edit' ? t('nav.edit') :
                                link.name === 'Fill & Sign' ? t('nav.fill_sign') :
                                link.name === 'Merge' ? t('nav.merge') :
                                link.name === 'Delete Pages' ? t('nav.delete_pages') :
                                link.name === 'Crop' ? t('nav.crop') : link.name;
              return (
                 <a 
                   key={link.name}
                   href={link.href}
                   onClick={(e) => {
                     e.preventDefault();
                     setMobileMenuOpen(false);
                     if (link.name === 'Compress') onNavigate('compress-pdf');
                     else if (link.name === 'Merge') onNavigate('merge-pdf');
                     else if (link.name === 'Extract Pages') onNavigate('extract-pages');
                     else if (link.name === 'Delete Pages') onNavigate('delete-pages');
                     else if (link.name === 'Crop') onNavigate('crop-pdf');
                     else if (link.name === 'Edit') onNavigate('pdf-editor');
                     else onNavigate('home');
                   }}
                   className="py-3 px-4 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-xl text-gray-800 dark:text-gray-200 font-medium"
                 >
                   {linkLabel}
                 </a>
              );
           })}

           {/* Mobile My Other Projects section */}
           <div className="border-t border-gray-100 dark:border-slate-800 my-2 pt-3">
             <p className="px-4 text-xs font-bold text-gray-400 dark:text-gray-500 uppercase mb-2">{t('nav.other_projects', 'My Other Projects')}</p>
             <div className="space-y-1 px-2">
               {OTHER_PROJECTS.map((project) => (
                 <a
                   key={project.url}
                   href={project.url}
                   target="_blank"
                   rel="noopener noreferrer"
                   onClick={() => setMobileMenuOpen(false)}
                   className="flex items-center justify-between p-2.5 rounded-xl hover:bg-brand-50 dark:hover:bg-slate-800 hover:text-brand-600 dark:hover:text-brand-400 text-gray-700 dark:text-gray-300 text-sm font-medium transition-colors"
                 >
                   <div className="flex items-center gap-2.5">
                     <ExternalLink className="w-4 h-4 text-brand-500" />
                     <span data-no-translate="true">{project.name}</span>
                   </div>
                   <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-gray-400">
                     {project.badge}
                   </span>
                 </a>
               ))}
             </div>
           </div>

           <div className="border-t border-gray-100 dark:border-slate-800 my-2 pt-4">
             <p className="px-4 text-xs font-bold text-gray-400 dark:text-gray-500 uppercase mb-3">{t('nav.all_tools')}</p>
             {TOOL_CATEGORIES.map(cat => {
               const catMap: Record<string, string> = {
                 'MOST POPULAR': 'cat.popular',
                 'MERGE': 'cat.merge',
                 'SPLIT': 'cat.split',
                 'EDIT & SIGN': 'cat.edit_sign',
                 'COMPRESS & SCANS': 'cat.compress',
                 'SECURITY': 'cat.security',
                 'CONVERT FROM PDF': 'cat.convert_from',
                 'CONVERT TO PDF': 'cat.convert_to',
                 'OTHERS': 'cat.others',
               };
               return (
               <div key={cat.title} className="mb-6 px-4">
                 <p className="text-xs font-bold text-brand-600 dark:text-brand-400 mb-2">{t(catMap[cat.title] || cat.title, cat.title)}</p>
                 <div className="pl-3 border-l-2 border-gray-100 dark:border-slate-800 space-y-2">
                   {cat.items.slice(0, 5).map(item => (
                     <a 
                       key={item.id} 
                       href="#" 
                       onClick={(e) => handleToolClick(item.id, e)}
                       className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-300 py-1 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                     >
                        <span>{t(`tool.${item.id}.title`, item.title)}</span>
                        {item.isNew && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                            {t('badge.new', 'New')}
                          </span>
                        )}
                     </a>
                   ))}
                 </div>
               </div>
               );
             })}
           </div>
        </div>
      )}
    </nav>
    <LanguageModal isOpen={langModalOpen} onClose={() => setLangModalOpen(false)} />
    </>
  );
};

export default Navbar;
