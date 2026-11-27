FOCUS GUARDIAN MOBILE - PROJET ANDROID (SOURCE)


Ce paquet est un projet source Android/Capacitor preparatoire, PAS un APK deja compile.
Il encapsule le prototype web dans une application Android et utilise la page locale du WebView (localhost) pour le contexte camera securise.


PRE-REQUIS WINDOWS
1. Installe Node.js LTS : https://nodejs.org
2. Installe Android Studio, puis dans SDK Manager installe Android SDK Platform et Build Tools.
3. Installe un JDK compatible avec la version de Gradle/Android Studio.
4. Connecte le Spark 40 Pro en USB (optionnel; pour installer/tester directement).


COMPILER
1. Dezippe tout ce dossier.
2. Double-clique CREER_APK.bat.
3. Attends l'installation des paquets, la creation du projet Android et la compilation.
4. APK debug genere : android\app\build\outputs\apk\debug\app-debug.apk
5. Copie l'APK sur ton TECNO Spark 40 Pro et installe-le. Autorise la camera si Android le demande.

NOTES
- Ce build script utilise internet pour npm, Capacitor, MediaPipe et son modele de vision.
- Le prototype actuel est une demonstration de vigilance, pas un dispositif medical.
- L'analyse video est effectuee dans le navigateur WebView; le flux camera n'est pas sauvegarde.
- Les alertes de sommeil et le score sont approximatifs; ne pas utiliser pour conduire ou prendre des decisions de securite.
- Le script de build est destine a Windows. Il ne compile pas l'APK dans cet environnement de preparation.
