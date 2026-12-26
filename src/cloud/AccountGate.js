import React, {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,Keyboard,KeyboardAvoidingView,Linking,Platform,Pressable,StyleSheet,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {Ionicons} from '@expo/vector-icons';
import {BrandMark} from '../design/BrandMark';
import {Text,TextInput} from '../design/Text';
import {useTheme,themedStyles} from '../design/theme';
import {KeyboardScrollView} from '../design/KeyboardScrollView';
import {Button,Sheet} from '../workouts/ui';
const {radii,spacing,typography} = require('../design/tokens');
const {passwordChecks,passwordPolicy,registrationReady} = require('./access');

export function GateFrame({children}) {
  const s = useStyles();
  const {mode} = useTheme();
  return <SafeAreaView style={s.root}>
    <StatusBar style={mode==='light'?'dark':'light'}/>
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS==='ios'?'padding':undefined}>
      <KeyboardScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        {children}
      </KeyboardScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
export function GateTitle({children}) {
  const s = useStyles();
  return <Text accessibilityRole="header" style={s.title}>{children}</Text>;
}
export function GateCopy({children}) {
  const s = useStyles();
  return <Text style={s.copy}>{children}</Text>;
}
export function GatePanel({children}) {
  const s = useStyles();
  return <View style={s.panel}>{children}</View>;
}

function LegalLinks({legal,onFailure}) {
  const s = useStyles();
  return <View style={s.links}>
    {[['Privacy policy',legal?.privacy,legal?.privacyVersion],['Terms of use',legal?.terms,legal?.termsVersion],
      ['Account deletion',legal?.deletion]].map(([label,url,version]) => url &&
      <Pressable key={label} accessibilityRole="link" style={s.linkTarget} onPress={() => {
        void Linking.openURL(url).catch(onFailure);
      }}><Text style={s.link}>{label}{version && !legal.draft ? ` · ${version}` : ''}</Text></Pressable>)}
  </View>;
}
function Input({label,value,change,email,fresh,disabled}) {
  const s = useStyles();
  const {colors} = useTheme();
  const [shown,setShown] = useState(false);
  return <View style={s.field}>
    <Text style={s.copy}>{label}</Text>
    <View style={s.inputRow}>
      <TextInput accessibilityLabel={label} value={value} onChangeText={change} autoCapitalize="none"
        autoCorrect={false} secureTextEntry={!email&&!shown} keyboardType={email?'email-address':'default'}
        autoComplete={email?'email':fresh?'new-password':'current-password'} maxLength={email?254:128}
        editable={!disabled} style={s.input}/>
      {!email && <Pressable accessibilityRole="button" accessibilityLabel={`${shown?'Hide':'Show'} ${label.toLowerCase()}`}
        accessibilityState={{disabled}} disabled={disabled} style={s.eye} onPress={() => setShown(value=>!value)}>
        <Ionicons name={shown?'eye-off-outline':'eye-outline'} size={22} color={colors.accent}/>
      </Pressable>}
    </View>
  </View>;
}
const documentTitles = {terms:'Terms of Service',privacy:'Privacy Policy'};

function RegistrationTerms({legal,document,showDocument,busy,notice,onFailure,onAgree,onCancel}) {
  const s = useStyles();
  const reader = legal.documents[document];
  function reference(href) {
    if (href === 'privacy.html' || href === 'terms.html') {
      showDocument(href === 'privacy.html' ? 'privacy' : 'terms');
      return;
    }
    const url = href === 'delete-account.html' ? legal.deletion : href;
    if (/^(https:\/\/|mailto:)/i.test(url || '')) void Linking.openURL(url).catch(onFailure);
  }
  return <Sheet title={documentTitles[document] || 'Terms and Conditions'} close={onCancel} contentKey={document} bottom>
    {legal.draft && <GateCopy>Development draft. Use synthetic test accounts only.</GateCopy>}
    {reader ? <>
      <Button label="Back to summary" onPress={()=>showDocument('summary')}/>
      <GateCopy>Version {reader.version}</GateCopy>
      {reader.blocks.map(({kind,parts},index) => {
        const heading = kind.startsWith('h');
        return <Text key={index} style={heading ? s.section : s.copy} accessibilityRole={heading ? 'header' : undefined}>
          {kind === 'li' && '• '}
          {parts.map(({text,href},part) => href && (href !== 'delete-account.html' || legal.deletion) ?
            <Text key={part} accessibilityRole="link" style={s.link} onPress={()=>reference(href)}>{text}</Text> : text)}
        </Text>;
      })}
    </> : <>
      <GateCopy>By continuing, you agree to the Terms of Service and acknowledge the Privacy Policy.</GateCopy>
      <GateCopy>Athlune provides general fitness and nutrition guidance. Your account stores your fitness setup and eligible synced records.</GateCopy>
      <GateCopy>You choose Health Connect permissions, progress photo backup and backup of existing fitness records separately.</GateCopy>
      <Button label={documentTitles.terms} icon="document-text-outline" onPress={()=>showDocument('terms')} disabled={busy}/>
      <Button label={documentTitles.privacy} icon="document-text-outline" onPress={()=>showDocument('privacy')} disabled={busy}/>
      <Button primary label="Agree & create account" onPress={onAgree} disabled={busy}/>
      <Button label="Cancel" onPress={onCancel} disabled={busy}/>
      {busy && <ActivityIndicator accessibilityLabel="Creating account"/>}
    </>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
  </Sheet>;
}

export function AccountGate({cloud,configuration=false}) {
  const s = useStyles();
  const [page,setPage] = useState(cloud.authPage);
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [again,setAgain] = useState('');
  const [sheet,setSheet] = useState(null);
  const agreeing = useRef(false);
  const [notice,setNotice] = useState('');
  const [now,setNow] = useState(Date.now());
  const legal = cloud.authConfig?.legal;
  const legalReady = registrationReady(legal);
  const policy = cloud.authConfig?.policy || passwordPolicy();
  const view = configuration ? 'configuration' : cloud.reset ? 'reset' : cloud.pending ? 'verify' : page;
  const register = view==='register';
  const fresh = register || view==='reset';
  const form = ['register','login','recover','reset'].includes(view);
  const disabled = !!cloud.busy;
  const checks = fresh ? passwordChecks(password,policy) : [];
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const canSubmit = !disabled && (view==='reset'||emailValid) &&
    (view==='recover'||(fresh ? checks.every(check=>check.met)&&password===again : password.length>0));
  const expired = cloud.pending?.expires <= now;
  const seconds = Math.max(0,Math.ceil((cloud.pending?.resendAt-now)/1000)) || 0;
  useEffect(() => setPage(cloud.authPage),[cloud.authPage]);
  useEffect(() => {
    setSheet(null);
    setPassword('');
    setAgain('');
  },[view]);
  useEffect(() => {
    if (!cloud.pending) return;
    const tick = () => setNow(Date.now());
    tick();
    const remaining = cloud.pending.resendAt-Date.now();
    const timer = remaining > 0 ? setInterval(()=>{
      tick();
      if (Date.now()>=cloud.pending.resendAt) clearInterval(timer);
    },1000) : null;
    const expiry = setTimeout(tick,Math.max(0,cloud.pending.expires-Date.now()));
    const state = AppState.addEventListener('change',tick);
    return () => {clearInterval(timer);clearTimeout(expiry);state.remove();};
  },[cloud.pending]);

  function go(next) {
    setNotice('');
    setSheet(null);
    setPage(next);
  }
  async function send() {
    const submitted = password;
    setPassword('');
    setAgain('');
    if (view === 'reset') {
      if (await cloud.resetPassword(submitted)) go('login');
      return;
    }
    await cloud.startAuth(view,email,submitted);
  }
  function beginRegistration() {
    setNotice('');
    if (!emailValid) return setNotice('Enter a valid email address.');
    const failed = checks.filter(check=>!check.met);
    if (failed.length) return setNotice(failed.map(check=>check.label).join('. ')+'.');
    if (password!==again) return setNotice('Passwords must match.');
    if (!legalReady) return setNotice(legal?.configuration || 'Registration requires the approved legal documents for this build.');
    Keyboard.dismiss();
    agreeing.current = false;
    setSheet('summary');
  }
  async function agree() {
    if (agreeing.current || !canSubmit || sheet !== 'summary' || !legalReady) return;
    agreeing.current = true;
    setNotice('');
    let completed = false;
    try {
      completed = await cloud.startAuth('register',email,password,true);
      if (completed) {
        setSheet(null);
        setPassword('');
        setAgain('');
      }
    } finally {
      if (!completed) agreeing.current = false;
    }
  }
  function closeTerms() {
    if (!agreeing.current) {
      setNotice('');
      setSheet(null);
    }
  }
  async function changeEmail(next) {
    if (await cloud.cancelPending()) go(next);
  }
  async function openMail() {
    const url = Platform.OS==='ios' ? 'message://' : 'mailto:';
    try {
      await Linking.openURL(url);
    } catch {
      setNotice('Open your inbox in your usual email app or browser.');
    }
  }
  const titles = {register:'Create your account',login:'Sign in',recover:'Recover your password',reset:'Choose a new password'};
  return <GateFrame>
    {view === 'welcome' && <>
      <View style={s.brand}><BrandMark size={74}/><Text style={s.wordmark}>ATHLUNE</Text>
        <Text style={s.tag}>TRAIN / FUEL / EVOLVE</Text></View>
      <GateTitle>Built for progress. Designed for you.</GateTitle>
      <GateCopy>Plan your training, log your nutrition and see how your fitness progresses over time.</GateCopy>
      <Button primary label="Get started" onPress={()=>go('register')}/>
      <Button label="Sign in" onPress={()=>go('login')}/>
      <LegalLinks legal={legal?.documents?.status === 'approved' ? legal : {deletion:legal?.deletion}}
        onFailure={()=>setNotice('The document could not be opened.')}/>
    </>}
    {view === 'configuration' && <>
      <BrandMark size={64}/>
      <GateTitle>Account setup required</GateTitle>
      <GateCopy>{cloud.unavailable}</GateCopy>
      <Button primary label="Retry configuration" onPress={cloud.retryAuth}/>
    </>}
    {view === 'verify' && <>
      <BrandMark size={58}/>
      <GateTitle>{cloud.pending.purpose==='confirm'?'Verify your email':'Check your recovery email'}</GateTitle>
      {expired && <GateCopy>This email request has expired. Start again to request a fresh link.</GateCopy>}
      <GateCopy>Open the latest link sent to {cloud.pending.email} on this device.</GateCopy>
      <Button primary label="Open email app" onPress={()=>{void openMail();}}/>
      <Button label={seconds?`Resend in ${seconds} s`:'Resend email'} disabled={disabled||expired||seconds>0}
        onPress={()=>{void cloud.resend();}}/>
      <Button label="Change email address" disabled={disabled}
        onPress={()=>{void changeEmail(cloud.pending.purpose==='confirm'?'register':'recover');}}/>
      <Button label="Back to sign in" disabled={disabled} onPress={()=>{void changeEmail('login');}}/>
    </>}
    {form && <>
      <BrandMark size={52}/>
      <GateTitle>{titles[view]}</GateTitle>
      <GatePanel>
        {view==='recover' && <GateCopy>Request a password reset link and open it on this device.</GateCopy>}
        {view!=='reset' && <Input key="email" label="Email address" email value={email} change={setEmail} disabled={disabled}/>}
        {view!=='recover' && <Input key={view} label={view==='reset'?'New password':'Password'}
          fresh={fresh} value={password} change={setPassword} disabled={disabled}/>}
        {fresh && <>
          <Input key="repeat" label="Confirm password" fresh value={again} change={setAgain} disabled={disabled}/>
          {!register && <View style={s.checklist}>{checks.map(check => <Text key={check.label} style={check.met?s.met:s.copy}
            accessibilityLabel={`${check.label}. ${check.met?'Met':'Required'}`}>{check.met?'✓  ':''}{check.label}</Text>)}</View>}
          {!register && !!again && password!==again && <GateCopy>Passwords must match.</GateCopy>}
        </>}
        <Button primary label={{login:'Sign in',register:'Create account',recover:'Send recovery email',reset:'Update password'}[view]}
          disabled={register ? disabled : !canSubmit} onPress={register ? beginRegistration : ()=>{void send();}}/>
      </GatePanel>
      {view==='login' && <>
        <Button label="Forgot password" onPress={()=>go('recover')} disabled={disabled}/>
        <Button label="Create account" onPress={()=>go('register')} disabled={disabled}/>
        {!!cloud.notice && <Button label="Retry saved session" onPress={cloud.retryAuth} disabled={disabled}/>}
      </>}
      {view==='register' && <Button label="Sign in" onPress={()=>go('login')} disabled={disabled}/>}
      {view==='recover' && <Button label="Back to sign in" onPress={()=>go('login')} disabled={disabled}/>}
      {view==='reset' && <Button label="Cancel recovery" onPress={()=>{void cloud.signOut();}} disabled={disabled}/>}
    </>}
    {disabled && <ActivityIndicator accessibilityLabel="Account request in progress"/>}
    {!sheet && !!(notice||cloud.notice) && <Text accessibilityLiveRegion="polite" style={s.notice}>{notice||cloud.notice}</Text>}
    {register && sheet && legalReady && <RegistrationTerms legal={legal} document={sheet} showDocument={setSheet}
      busy={disabled} notice={notice||cloud.notice} onCancel={closeTerms} onAgree={()=>{void agree();}}
      onFailure={()=>setNotice('The link could not be opened.')}/>}
  </GateFrame>;
}

const useStyles = themedStyles(C=>StyleSheet.create({
  root:{flex:1,backgroundColor:C.background},
  content:{width:'100%',maxWidth:620,alignSelf:'center',paddingHorizontal:spacing.screen,paddingTop:spacing.feature,
    paddingBottom:spacing.feature,gap:spacing.lg},
  brand:{alignItems:'flex-start',gap:spacing.md,paddingBottom:spacing.md},
  wordmark:{color:C.text,fontSize:36,fontWeight:'900',letterSpacing:-1},
  tag:{color:C.accent,fontSize:typography.caption,fontWeight:'800',letterSpacing:1.5},
  title:{color:C.text,fontSize:typography.display,fontWeight:'800',letterSpacing:-.7},
  copy:{color:C.secondary,fontSize:typography.body,lineHeight:22},
  met:{color:C.success,fontSize:typography.caption,lineHeight:20},
  panel:{backgroundColor:C.surface,borderColor:C.divider,borderWidth:1,borderRadius:radii.panel,padding:spacing.lg,gap:spacing.md},
  field:{gap:spacing.xs},
  inputRow:{flexDirection:'row',alignItems:'center',minHeight:52,backgroundColor:C.field,borderColor:C.outline,
    borderWidth:1,borderRadius:radii.field},
  input:{flex:1,minHeight:48,paddingHorizontal:spacing.md,paddingVertical:spacing.sm,color:C.text,fontSize:typography.body},
  eye:{width:52,height:48,justifyContent:'center',alignItems:'center'},
  checklist:{gap:spacing.xs},
  links:{flexDirection:'row',flexWrap:'wrap',gap:spacing.lg},
  linkTarget:{minHeight:48,justifyContent:'center'},
  link:{color:C.accent,fontWeight:'700',fontSize:typography.body},
  section:{color:C.text,fontSize:typography.body,fontWeight:'800'},
  notice:{color:C.text,fontSize:typography.body,backgroundColor:C.raised,borderRadius:radii.control,padding:spacing.md},
}));
